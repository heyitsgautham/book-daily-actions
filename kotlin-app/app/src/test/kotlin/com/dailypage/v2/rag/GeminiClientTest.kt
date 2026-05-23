package com.dailypage.v2.rag

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.utils.io.ByteReadChannel
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlinx.serialization.json.buildJsonObject

class GeminiClientTest {

    private fun mockOk(body: String) = MockEngine {
        respond(
            content = ByteReadChannel(body),
            status = HttpStatusCode.OK,
            headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
        )
    }

    @Test fun missing_key_returns_missing_key_err() = runTest {
        val client = GeminiClient(apiKey = { "" }, engine = mockOk("{}"))
        val r = client.generateText("hi")
        assertTrue(r is GeminiClient.Result.Err)
        assertEquals(GeminiClient.ErrorCode.MISSING_KEY, (r as GeminiClient.Result.Err).code)
    }

    @Test fun successful_text_response() = runTest {
        val body = """
            {"candidates":[{"content":{"parts":[{"text":"hello world"}]}}]}
        """.trimIndent()
        val client = GeminiClient(apiKey = { "AIzaSyValid000000000000000000000000000" }, engine = mockOk(body))
        val r = client.generateText("greet me")
        assertTrue(r is GeminiClient.Result.Ok)
        assertEquals("hello world", (r as GeminiClient.Result.Ok).value)
    }

    @Test fun rate_limit_returns_rate_limit_err() = runTest {
        val engine = MockEngine { respond(content = ByteReadChannel(""), status = HttpStatusCode.TooManyRequests) }
        val client = GeminiClient(apiKey = { "AIzaSyValid000000000000000000000000000" }, engine = engine)
        val r = client.generateText("hi")
        assertEquals(GeminiClient.ErrorCode.RATE_LIMIT, (r as GeminiClient.Result.Err).code)
    }

    @Test fun unauthorized_returns_invalid_key_err() = runTest {
        val engine = MockEngine { respond(content = ByteReadChannel(""), status = HttpStatusCode.Forbidden) }
        val client = GeminiClient(apiKey = { "AIzaSyValid000000000000000000000000000" }, engine = engine)
        val r = client.generateText("hi")
        assertEquals(GeminiClient.ErrorCode.INVALID_KEY, (r as GeminiClient.Result.Err).code)
    }

    @Test fun successful_embed_returns_float_vector() = runTest {
        val body = """{"embedding":{"values":[0.1, 0.2, 0.3]}}"""
        val client = GeminiClient(apiKey = { "AIzaSyValid000000000000000000000000000" }, engine = mockOk(body))
        val r = client.embed("text", "RETRIEVAL_QUERY")
        assertTrue(r is GeminiClient.Result.Ok)
        val v = (r as GeminiClient.Result.Ok).value
        assertEquals(3, v.size)
        assertEquals(0.2f, v[1], 1e-6f)
    }

    @Test fun generate_json_unwraps_response_text() = runTest {
        val body = """{"candidates":[{"content":{"parts":[{"text":"{\"items\":[{\"action\":\"do it\",\"source_id\":1}]}"}]}}]}"""
        val client = GeminiClient(apiKey = { "AIzaSyValid000000000000000000000000000" }, engine = mockOk(body))
        val r = client.generateJson("p", buildJsonObject {  })
        assertTrue(r is GeminiClient.Result.Ok)
        val obj: JsonObject = (r as GeminiClient.Result.Ok).value
        assertTrue(obj.containsKey("items"))
    }
}
