package com.dailypage.v2.rag

import com.dailypage.v2.data.model.Chunk
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.utils.io.ByteReadChannel
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PlanGeneratorTest {

    private fun chunk(id: String, book: String, vector: FloatArray = floatArrayOf(1f, 0f)) = Chunk(
        id = id,
        bookId = book,
        text = "Passage $id about doing one small thing today.",
        page = 3,
        embedding = Embeddings.pack(vector)
    )

    private val sources = listOf(1 to chunk("a", "b1"), 2 to chunk("b", "b2"), 3 to chunk("c", "b3"))

    private fun reply(json: String): JsonObject = Json.parseToJsonElement(json).jsonObject

    private fun ids(): () -> String {
        var n = 0
        return { "id-${++n}" }
    }

    @Test fun actions_land_on_their_source_when_the_model_reorders_them() {
        val resp = reply(
            """{"items":[
                {"action":"Do C.","source_id":3},
                {"action":"Do A.","source_id":1},
                {"action":"Do B.","source_id":2}]}"""
        )
        val items = PlanGenerator.alignToSources("2026-03-10", resp, sources, 3, ids())
        assertEquals(listOf("a" to "Do A.", "b" to "Do B.", "c" to "Do C."), items.map { it.chunkId to it.action })
        assertEquals(listOf(0, 1, 2), items.map { it.orderIndex })
    }

    @Test fun a_source_the_model_skipped_is_dropped_not_left_blank() {
        val resp = reply("""{"items":[{"action":"Do A.","source_id":1},{"action":"  ","source_id":2},{"action":"Do C.","source_id":3}]}""")
        val items = PlanGenerator.alignToSources("2026-03-10", resp, sources, 3, ids())
        assertEquals(listOf("a", "c"), items.map { it.chunkId })
        assertEquals(listOf(0, 1), items.map { it.orderIndex })
    }

    @Test fun a_reply_without_source_ids_falls_back_to_position() {
        val resp = reply("""{"items":[{"action":"First."},{"action":"Second."}]}""")
        val items = PlanGenerator.alignToSources("2026-03-10", resp, sources, 3, ids())
        assertEquals(listOf("a" to "First.", "b" to "Second."), items.map { it.chunkId to it.action })
    }

    @Test fun a_reply_without_items_gives_nothing() {
        assertEquals(emptyList<Any>(), PlanGenerator.alignToSources("2026-03-10", reply("{}"), sources, 3, ids()))
    }

    @Test fun boilerplate_and_garbled_text_is_filtered() {
        assertTrue(PlanGenerator.isBoilerplate("This eBook is from Project Gutenberg."))
        assertTrue(PlanGenerator.isBoilerplate("ÃÂÃÂÃÂ broken encoding"))
        assertEquals(false, PlanGenerator.isBoilerplate("Walk for ten minutes after lunch."))
    }

    @Test fun build_retrieves_one_passage_per_book_and_keeps_the_models_actions() = runTest {
        // HyDE and the final JSON both hit generateContent; the query embedding hits embedContent.
        var generateCalls = 0
        val engine = MockEngine { request ->
            val body = if (request.url.encodedPath.endsWith(":embedContent")) {
                """{"embedding":{"values":[1.0, 0.0]}}"""
            } else if (generateCalls++ == 0) {
                """{"candidates":[{"content":{"parts":[{"text":"A hypothetical passage."}]}}]}"""
            } else {
                val json = """{"items":[{"action":"Do two.","source_id":2},{"action":"Do one.","source_id":1}]}"""
                """{"candidates":[{"content":{"parts":[{"text":${Json.encodeToString(String.serializer(), json)}}]}}]}"""
            }
            respond(
                content = ByteReadChannel(body),
                status = HttpStatusCode.OK,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            )
        }
        val gemini = GeminiClient(apiKey = { "AIzaSyValid000000000000000000000000000" }, engine = engine)
        val chunks = listOf(
            chunk("b1-best", "b1", floatArrayOf(1f, 0f)),
            chunk("b1-next", "b1", floatArrayOf(0.9f, 0.1f)),
            chunk("b2-best", "b2", floatArrayOf(0.8f, 0.2f)),
            chunk("b2-off", "b2", floatArrayOf(0f, 1f))
        )

        val r = PlanGenerator(gemini).build("2026-03-10", "Busy day.", chunks, listOf("b1", "b2"), count = 2)

        assertTrue(r is GeminiClient.Result.Ok)
        val items = (r as GeminiClient.Result.Ok).value
        assertEquals(listOf("b1-best" to "Do one.", "b2-best" to "Do two."), items.map { it.chunkId to it.action })
    }
}
