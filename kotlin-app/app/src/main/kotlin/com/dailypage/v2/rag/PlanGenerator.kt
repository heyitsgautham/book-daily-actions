package com.dailypage.v2.rag

import com.dailypage.v2.data.model.Chunk
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import java.util.UUID
import kotlin.math.ceil
import kotlin.math.max
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject

// Port of public-mobile/src/services/rag.js. HyDE expansion → embed →
// per-book top-K retrieval round-robin → LLM action generation with
// one action per pre-picked source chunk.

class PlanGenerator(private val gemini: GeminiClient, private val boilerplateGuard: (String) -> Boolean = ::isBoilerplate) {
    private val minScore = 0.55f
    private val k = 14

    suspend fun build(
        date: String,
        transcript: String,
        chunks: List<Chunk>,
        bookIds: List<String>,
        count: Int,
        excludeChunkIds: Set<String> = emptySet()
    ): GeminiClient.Result<List<PlanItem>> {
        val trimmedTranscript = transcript.ifBlank {
            "Mix it up — surprise me with a varied set of practical actions."
        }
        val passage = when (val r = gemini.generateText(hyde(trimmedTranscript), temperature = 0.5, maxTokens = 400)) {
            is GeminiClient.Result.Ok -> r.value
            is GeminiClient.Result.Err -> return r
        }
        val q = when (val r = gemini.embed(passage, "RETRIEVAL_QUERY")) {
            is GeminiClient.Result.Ok -> r.value
            is GeminiClient.Result.Err -> return r
        }
        val perBook = max(6, ceil(k.toDouble() / max(1, bookIds.size)).toInt() + 3)
        val buckets = HashMap<String, List<Pair<Chunk, Float>>>()
        for (id in bookIds) {
            val chunksForBook = chunks.filter { it.bookId == id }
            val scored = chunksForBook
                .filterNot { excludeChunkIds.contains(it.id) }
                .filterNot { boilerplateGuard(it.text) }
                .map { it to Embeddings.cosine(q, Embeddings.unpack(it.embedding)) }
                .filter { it.second >= minScore }
                .sortedByDescending { it.second }
                .take(perBook)
            if (scored.isNotEmpty()) buckets[id] = scored
        }
        if (buckets.isEmpty()) {
            return GeminiClient.Result.Err(GeminiClient.ErrorCode.EMPTY, "No book chunks pass relevance threshold.")
        }
        val orderedBookIds = buckets.entries
            .sortedByDescending { it.value.first().second }
            .map { it.key }
        val filtered = ArrayList<Chunk>()
        var rank = 0
        while (filtered.size < k) {
            var advanced = false
            for (bid in orderedBookIds) {
                val list = buckets[bid] ?: continue
                if (rank < list.size) {
                    filtered.add(list[rank].first)
                    advanced = true
                    if (filtered.size >= k) break
                }
            }
            if (!advanced) break
            rank++
        }

        val picks = ArrayList<Chunk>()
        val pickedBooks = HashSet<String>()
        for (c in filtered) {
            if (pickedBooks.contains(c.bookId)) continue
            pickedBooks.add(c.bookId)
            picks.add(c)
            if (picks.size >= count) break
        }
        if (picks.size < count) {
            for (c in filtered) {
                if (c in picks) continue
                picks.add(c)
                if (picks.size >= count) break
            }
        }
        if (picks.isEmpty()) {
            return GeminiClient.Result.Err(GeminiClient.ErrorCode.EMPTY, "No retrievable chunks.")
        }

        val schema = buildJsonObject {
            put("type", JsonPrimitive("object"))
            put(
                "properties",
                buildJsonObject {
                    put(
                        "items",
                        buildJsonObject {
                            put("type", JsonPrimitive("array"))
                            put(
                                "items",
                                buildJsonObject {
                                    put("type", JsonPrimitive("object"))
                                    put(
                                        "properties",
                                        buildJsonObject {
                                            put("action", buildJsonObject { put("type", JsonPrimitive("string")) })
                                            put("source_id", buildJsonObject { put("type", JsonPrimitive("integer")) })
                                        }
                                    )
                                    put(
                                        "required",
                                        buildJsonArray {
                                            add(JsonPrimitive("action"))
                                            add(JsonPrimitive("source_id"))
                                        }
                                    )
                                }
                            )
                        }
                    )
                }
            )
            put("required", buildJsonArray { add(JsonPrimitive("items")) })
        }

        val sources = picks.mapIndexed { i, c -> i + 1 to c }
        val sourceBlock = sources.joinToString("\n") { (sid, c) ->
            "[$sid] (p.${c.page}) \"${c.text.replace("\"", "'").take(480)}\""
        }
        val requiredIds = sources.joinToString(", ") { it.first.toString() }
        val prompt = buildPrompt(count, trimmedTranscript, sourceBlock, requiredIds)

        val resp = when (val r = gemini.generateJson(prompt, schema, temperature = 0.7, maxTokens = 1200)) {
            is GeminiClient.Result.Ok -> r.value
            is GeminiClient.Result.Err -> return r
        }
        return GeminiClient.Result.Ok(alignToSources(date, resp, sources, count))
    }

    companion object {
        /**
         * Pairs each pre-picked source with the action the model wrote for it.
         * Items are matched by their source_id, so a reply that reorders or
         * skips items still lands each action on the passage it came from.
         * Only a reply with no usable source_ids falls back to position.
         * A source the model wrote nothing for is dropped rather than shown
         * as an empty card.
         */
        fun alignToSources(
            date: String,
            resp: JsonObject,
            sources: List<Pair<Int, Chunk>>,
            count: Int,
            newId: () -> String = { UUID.randomUUID().toString() }
        ): List<PlanItem> {
            val llmItems = resp["items"]?.jsonArray?.mapNotNull { it as? JsonObject } ?: return emptyList()
            val bySourceId = LinkedHashMap<Int, JsonObject>()
            for (item in llmItems) {
                val sid = (item["source_id"] as? JsonPrimitive)?.intOrNull ?: continue
                bySourceId.putIfAbsent(sid, item)
            }
            val knownIds = sources.map { it.first }.toSet()
            val matchById = bySourceId.keys.any { it in knownIds }
            return sources.take(count)
                .mapIndexedNotNull { i, (sid, chunk) ->
                    val item = if (matchById) bySourceId[sid] else llmItems.getOrNull(i)
                    val action = (item?.get("action") as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
                    if (action.isEmpty()) null else chunk to action
                }
                .mapIndexed { i, (chunk, action) ->
                    PlanItem(
                        id = newId(),
                        planDate = date,
                        orderIndex = i,
                        action = action,
                        bookId = chunk.bookId,
                        page = chunk.page,
                        chunkId = chunk.id,
                        sourceQuote = chunk.text.take(300),
                        status = PlanItemStatus.PENDING
                    )
                }
        }

        fun hyde(question: String) = """Please write a passage to answer the question
Try to include as many key details as possible.


$question


Passage:"""

        fun systemRules(n: Int) = """You turn book passages into $n specific actions the user can do TODAY.
Rules:
- Output EXACTLY $n items in the same order as the Required source_ids.
- For each Required source_id, write ONE action sentence inspired by that passage.
- Each action: single sentence, imperative, second-person ("you"), <= 22 words.
- Concrete behaviors over abstractions ("text one old friend" not "be social").
- Tie each action loosely to the user's today routine, but stay faithful to the passage."""

        fun buildPrompt(count: Int, transcript: String, sourceBlock: String, requiredIds: String) = buildString {
            append(systemRules(count)).append("\n\n")
            append("Today's routine: ").append(transcript).append("\n\n")
            append("Sources:\n").append(sourceBlock).append("\n\n")
            append("Required source_ids in order: ").append(requiredIds).append("\n\n")
            append("Return JSON: { items: [{ action, source_id }] }. Exactly ").append(count)
            append(" items, one per Required source_id, in that order.")
        }

        private val GARBLED = Regex("[^a-z0-9\\s.,;:'\"\\-?!()\\[\\]]{4,}", RegexOption.IGNORE_CASE)
        private val BOILERPLATE = Regex(
            "project gutenberg|etext|public domain|table of contents|copyright \\d{4}|all rights reserved|isbn|library of congress",
            RegexOption.IGNORE_CASE
        )

        fun isBoilerplate(text: String): Boolean = BOILERPLATE.containsMatchIn(text) || GARBLED.containsMatchIn(text)
    }
}
