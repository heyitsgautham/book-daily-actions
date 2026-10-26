package com.dailypage.v2.data

import android.content.Context
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.Book
import com.dailypage.v2.data.model.Chunk
import java.util.Base64
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

// Reads assets/seeds/manifest.json + individual book seed JSONs into Room.
// Idempotent — books with the same seed_slug are skipped on subsequent runs.
// Embeddings are stored base64 in the seed (little-endian float32, dim 768),
// decoded into the Chunk.embedding ByteArray.

class SeedLoader(private val ctx: Context, private val db: DailyPageDb) {

    data class SeedManifestEntry(
        val slug: String,
        val title: String,
        val author: String,
        val pages: Int,
        val chunkCount: Int,
        val coverPath: String,
        val seedPath: String
    )

    private val json = Json { ignoreUnknownKeys = true }

    suspend fun loadAll(): Int = withContext(Dispatchers.IO) {
        val manifest = parseManifest()
        val existing = db.bookDao().seedSlugs().toSet()
        var added = 0
        for (entry in manifest) {
            if (existing.contains(entry.slug)) continue
            loadOne(entry)
            added++
        }
        added
    }

    suspend fun loadOne(slug: String): Boolean = withContext(Dispatchers.IO) {
        val entry = parseManifest().firstOrNull { it.slug == slug } ?: return@withContext false
        val existing = db.bookDao().seedSlugs().toSet()
        if (existing.contains(slug)) return@withContext false
        loadOne(entry)
        true
    }

    private suspend fun loadOne(entry: SeedManifestEntry) {
        val seed = ctx.assets.open(entry.seedPath.removePrefix("assets/")).use { String(it.readBytes()) }
        val (book, chunks) = parseSeed(seed, entry)
        db.bookDao().upsert(book)
        db.chunkDao().insertAll(chunks)
    }

    private fun parseManifest(): List<SeedManifestEntry> {
        val txt = ctx.assets.open("seeds/manifest.json").use { String(it.readBytes()) }
        val arr = json.parseToJsonElement(txt).jsonObject["books"]?.jsonArray.orEmpty()
        return arr.map { el ->
            val o = el.jsonObject
            SeedManifestEntry(
                slug = o["slug"]!!.jsonPrimitive.content,
                title = o["title"]!!.jsonPrimitive.content,
                author = o["author"]!!.jsonPrimitive.content,
                pages = o["pages"]!!.jsonPrimitive.content.toInt(),
                chunkCount = o["chunkCount"]!!.jsonPrimitive.content.toInt(),
                coverPath = o["coverPath"]!!.jsonPrimitive.content,
                seedPath = o["seedPath"]!!.jsonPrimitive.content
            )
        }
    }

    fun manifest(): List<SeedManifestEntry> = parseManifest()

    companion object {
        /**
         * Turns one seed file into its book and chunks. Each chunk gets its
         * slice of the packed vectors, so a seed whose vectors do not cover
         * every chunk is rejected with a message instead of crashing the
         * startup load on an out-of-range copy.
         */
        fun parseSeed(
            text: String,
            entry: SeedManifestEntry,
            newId: () -> String = { UUID.randomUUID().toString() }
        ): Pair<Book, List<Chunk>> {
            val root = Json.parseToJsonElement(text).jsonObject
            val dim = root["dim"]?.jsonPrimitive?.content?.toIntOrNull() ?: 768
            val b64 = root["embeddings"]?.jsonPrimitive?.content.orEmpty()
            // The MIME decoder skips line breaks, as android.util.Base64 did.
            val packed = Base64.getMimeDecoder().decode(b64)
            val chunkArr = root["chunks"]?.jsonArray.orEmpty()
            val bytesPerVector = dim * 4
            require(packed.size == chunkArr.size * bytesPerVector) {
                "Seed ${entry.slug} has ${chunkArr.size} chunks but ${packed.size / bytesPerVector} vectors of $dim floats"
            }
            val bookId = "seed:${entry.slug}"
            val book = Book(
                id = bookId,
                title = entry.title,
                author = entry.author,
                pages = entry.pages,
                coverUrl = "asset://${entry.coverPath}",
                indexed = true,
                seedSlug = entry.slug,
                chunkCount = chunkArr.size
            )
            val chunks = chunkArr.mapIndexed { i, el ->
                val obj = el.jsonObject
                Chunk(
                    id = newId(),
                    bookId = bookId,
                    text = obj["text"]?.jsonPrimitive?.content.orEmpty(),
                    page = obj["page"]?.jsonPrimitive?.content?.toIntOrNull() ?: 0,
                    embedding = packed.copyOfRange(i * bytesPerVector, (i + 1) * bytesPerVector)
                )
            }
            return book to chunks
        }
    }
}
