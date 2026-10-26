package com.dailypage.v2.rag

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import io.ktor.utils.io.ByteReadChannel
import java.io.File
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

// The seed books ship with passage vectors from one embedding model. A query
// embedded with any other model, or at another size, cannot be compared with
// them, so retrieval silently finds nothing.
class EmbeddingModelTest {

    @Test fun query_embeddings_use_the_seed_books_model_and_size() {
        val manifest = Json.parseToJsonElement(File("src/main/assets/seeds/manifest.json").readText()).jsonObject
        assertEquals(manifest["model"]!!.jsonPrimitive.content, GeminiClient.EMBED_MODEL)
        assertEquals(manifest["dim"]!!.jsonPrimitive.int, GeminiClient.EMBED_DIM)
    }

    @Test fun embed_requests_name_the_model_and_ask_for_that_size() = runTest {
        var path = ""
        var body = ""
        val engine = MockEngine { request ->
            path = request.url.encodedPath
            body = (request.body as TextContent).text
            respond(
                content = ByteReadChannel("""{"embedding":{"values":[0.1]}}"""),
                status = HttpStatusCode.OK,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            )
        }
        GeminiClient(apiKey = { "AIzaSyValid000000000000000000000000000" }, engine = engine)
            .embed("Busy day.", "RETRIEVAL_QUERY")

        assertEquals("/v1beta/models/gemini-embedding-001:embedContent", path)
        val sent = Json.parseToJsonElement(body).jsonObject
        assertEquals("models/gemini-embedding-001", sent["model"]!!.jsonPrimitive.content)
        assertEquals(768, sent["outputDimensionality"]!!.jsonPrimitive.int)
        assertEquals("RETRIEVAL_QUERY", sent["taskType"]!!.jsonPrimitive.content)
    }
}
