package com.dailypage.v2.data

import com.dailypage.v2.rag.Embeddings
import java.io.File
import java.util.Base64
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class SeedLoaderTest {

    private val entry = SeedLoader.SeedManifestEntry(
        slug = "tiny",
        title = "Tiny Book",
        author = "A. Writer",
        pages = 2,
        chunkCount = 2,
        coverPath = "assets/covers/tiny.svg",
        seedPath = "assets/seeds/tiny.json"
    )

    private fun seed(vectors: List<FloatArray>, chunks: Int = vectors.size, dim: Int = 2): String {
        val packed = vectors.map { Embeddings.pack(it) }.fold(ByteArray(0)) { acc, b -> acc + b }
        val chunkJson = (1..chunks).joinToString(",") { """{"idx":$it,"page":$it,"text":"Passage $it."}""" }
        return """{"dim":$dim,"embeddings":"${Base64.getEncoder().encodeToString(packed)}","chunks":[$chunkJson]}"""
    }

    @Test fun each_chunk_gets_its_own_vector() {
        var n = 0
        val (book, chunks) = SeedLoader.parseSeed(
            seed(listOf(floatArrayOf(1f, 0f), floatArrayOf(0f, 1f))),
            entry
        ) { "id-${++n}" }

        assertEquals("seed:tiny", book.id)
        assertEquals("asset://assets/covers/tiny.svg", book.coverUrl)
        assertEquals(2, book.chunkCount)
        assertEquals(listOf("id-1", "id-2"), chunks.map { it.id })
        assertEquals(listOf("Passage 1.", "Passage 2."), chunks.map { it.text })
        assertEquals(listOf(1f, 0f), Embeddings.unpack(chunks[0].embedding).toList())
        assertEquals(listOf(0f, 1f), Embeddings.unpack(chunks[1].embedding).toList())
    }

    @Test fun base64_split_across_lines_still_decodes() {
        val raw = seed(listOf(floatArrayOf(1f, 0f), floatArrayOf(0f, 1f)))
        val wrapped = raw.replace(Regex("\"embeddings\":\"([^\"]+)\"")) { m ->
            "\"embeddings\":\"" + m.groupValues[1].chunked(8).joinToString("\\n") + "\""
        }
        assertEquals(2, SeedLoader.parseSeed(wrapped, entry).second.size)
    }

    @Test fun a_seed_with_too_few_vectors_is_rejected_with_a_message() {
        val err = assertThrows(IllegalArgumentException::class.java) {
            SeedLoader.parseSeed(seed(listOf(floatArrayOf(1f, 0f)), chunks = 2), entry)
        }
        assertEquals("Seed tiny has 2 chunks but 1 vectors of 2 floats", err.message)
    }

    @Test fun the_shipped_starter_book_parses_completely() {
        val manifest = Json.parseToJsonElement(File("src/main/assets/seeds/manifest.json").readText()).jsonObject
        val meta = manifest["books"]!!.jsonArray.single().jsonObject
        val shipped = entry.copy(
            slug = meta["slug"]!!.jsonPrimitive.content,
            chunkCount = meta["chunkCount"]!!.jsonPrimitive.int
        )
        val text = File("src/main/" + meta["seedPath"]!!.jsonPrimitive.content).readText()

        val (book, chunks) = SeedLoader.parseSeed(text, shipped)

        assertEquals(shipped.chunkCount, book.chunkCount)
        assertEquals(manifest["dim"]!!.jsonPrimitive.int * 4, chunks.first().embedding.size)
        assertTrue(chunks.all { it.text.isNotBlank() })
    }
}
