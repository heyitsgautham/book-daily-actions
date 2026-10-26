package com.dailypage.v2.rag

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

// Direct REST calls to Gemini's generateContent + embedContent endpoints.
// Mirrors public-mobile/src/services/gemini.js — same models, same payload
// shape, same fallback rules.

class GeminiClient(
    private val apiKey: () -> String,
    engine: HttpClientEngine = OkHttp.create(),
    private val baseUrl: String = "https://generativelanguage.googleapis.com"
) {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    private val http: HttpClient = HttpClient(engine) {
        install(ContentNegotiation) { json(json) }
        expectSuccess = false
    }

    companion object {
        // Same model as the Capacitor app. Its thinking is switched off on
        // every call (NO_THINKING), or it spends the maxOutputTokens budget
        // before writing any visible text.
        const val GEN_MODEL = "gemini-2.5-flash"

        // Must match the model and size the seed books were embedded with
        // (assets/seeds/manifest.json), or query and passage vectors live in
        // different spaces and retrieval finds nothing.
        const val EMBED_MODEL = "gemini-embedding-001"
        const val EMBED_DIM = 768
    }

    sealed class Result<out T> {
        data class Ok<T>(val value: T) : Result<T>()
        data class Err(val code: ErrorCode, val message: String) : Result<Nothing>()
    }

    enum class ErrorCode { MISSING_KEY, INVALID_KEY, RATE_LIMIT, NETWORK, BAD_JSON, EMPTY, UNKNOWN }

    suspend fun embed(text: String, taskType: String): Result<FloatArray> {
        val key = apiKey().trim()
        if (key.isEmpty()) return Result.Err(ErrorCode.MISSING_KEY, "Add a Gemini API key in Profile.")
        val req = EmbedRequest(
            model = "models/$EMBED_MODEL",
            content = ContentBlock(parts = listOf(Part(text = text))),
            taskType = taskType,
            outputDimensionality = EMBED_DIM
        )
        return runCatching {
            val resp = http.post("$baseUrl/v1beta/models/$EMBED_MODEL:embedContent?key=$key") {
                contentType(ContentType.Application.Json)
                setBody(req)
            }
            if (resp.status == HttpStatusCode.TooManyRequests) {
                return Result.Err(ErrorCode.RATE_LIMIT, "Rate limit hit.")
            }
            if (resp.status == HttpStatusCode.Forbidden || resp.status == HttpStatusCode.Unauthorized) {
                return Result.Err(ErrorCode.INVALID_KEY, "API key rejected.")
            }
            if (resp.status.value !in 200..299) {
                return Result.Err(ErrorCode.UNKNOWN, "HTTP ${resp.status.value}: ${resp.bodyAsText().take(200)}")
            }
            val body = json.parseToJsonElement(resp.bodyAsText()).jsonObject
            val values = body["embedding"]?.jsonObject?.get("values")?.jsonArray
                ?: return Result.Err(ErrorCode.BAD_JSON, "No embedding in response.")
            Result.Ok(FloatArray(values.size) { values[it].jsonPrimitive.content.toFloat() })
        }.getOrElse { Result.Err(ErrorCode.NETWORK, it.message.orEmpty()) }
    }

    suspend fun generateText(prompt: String, temperature: Double = 0.5, maxTokens: Int = 800): Result<String> {
        val key = apiKey().trim()
        if (key.isEmpty()) return Result.Err(ErrorCode.MISSING_KEY, "Add a Gemini API key in Profile.")
        val req = GenerateRequest(
            contents = listOf(ContentBlock(parts = listOf(Part(text = prompt)))),
            generationConfig = GenerationConfig(
                temperature = temperature,
                maxOutputTokens = maxTokens,
                thinkingConfig = NO_THINKING
            )
        )
        return runCatching {
            val resp = http.post("$baseUrl/v1beta/models/$GEN_MODEL:generateContent?key=$key") {
                contentType(ContentType.Application.Json)
                setBody(req)
            }
            mapHttpError(resp.status)?.let { return it }
            val text = pluckText(resp.bodyAsText()) ?: return Result.Err(ErrorCode.EMPTY, "No text in response.")
            Result.Ok(text)
        }.getOrElse { Result.Err(ErrorCode.NETWORK, it.message.orEmpty()) }
    }

    /** Returns the model's response as a JSON tree (already parsed). */
    suspend fun generateJson(prompt: String, schema: JsonElement, temperature: Double = 0.7, maxTokens: Int = 1200): Result<JsonObject> {
        val key = apiKey().trim()
        if (key.isEmpty()) return Result.Err(ErrorCode.MISSING_KEY, "Add a Gemini API key in Profile.")
        val req = GenerateRequest(
            contents = listOf(ContentBlock(parts = listOf(Part(text = prompt)))),
            generationConfig = GenerationConfig(
                temperature = temperature,
                maxOutputTokens = maxTokens,
                responseMimeType = "application/json",
                responseSchema = schema,
                thinkingConfig = NO_THINKING
            )
        )
        return runCatching {
            val resp = http.post("$baseUrl/v1beta/models/$GEN_MODEL:generateContent?key=$key") {
                contentType(ContentType.Application.Json)
                setBody(req)
            }
            mapHttpError(resp.status)?.let { return it }
            val text = pluckText(resp.bodyAsText()) ?: return Result.Err(ErrorCode.EMPTY, "No JSON in response.")
            val obj = json.parseToJsonElement(text).jsonObject
            Result.Ok(obj)
        }.getOrElse { Result.Err(ErrorCode.NETWORK, it.message.orEmpty()) }
    }

    private fun mapHttpError(status: HttpStatusCode): Result<Nothing>? = when {
        status.value in 200..299 -> null

        status == HttpStatusCode.TooManyRequests -> Result.Err(ErrorCode.RATE_LIMIT, "Rate limit hit.")

        status == HttpStatusCode.Forbidden || status == HttpStatusCode.Unauthorized ->
            Result.Err(ErrorCode.INVALID_KEY, "API key rejected.")

        else -> Result.Err(ErrorCode.UNKNOWN, "HTTP ${status.value}")
    }

    private fun pluckText(raw: String): String? {
        val root = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return null
        val candidates = root["candidates"]?.jsonArray ?: return null
        val first = candidates.firstOrNull()?.jsonObject ?: return null
        val parts = first["content"]?.jsonObject?.get("parts")?.jsonArray ?: return null
        return parts.firstOrNull()?.jsonObject?.get("text")?.jsonPrimitive?.content
    }
}

// --- Wire types

@Serializable
private data class EmbedRequest(
    val model: String,
    val content: ContentBlock,
    @SerialName("taskType") val taskType: String,
    val outputDimensionality: Int
)

@Serializable
private data class GenerateRequest(val contents: List<ContentBlock>, val generationConfig: GenerationConfig? = null)

@Serializable
private data class GenerationConfig(
    val temperature: Double? = null,
    val maxOutputTokens: Int? = null,
    val responseMimeType: String? = null,
    val responseSchema: JsonElement? = null,
    val thinkingConfig: ThinkingConfig? = null
)

@Serializable
private data class ThinkingConfig(val thinkingBudget: Int)

private val NO_THINKING = ThinkingConfig(thinkingBudget = 0)

@Serializable
private data class ContentBlock(val parts: List<Part>, val role: String? = null)

@Serializable
private data class Part(val text: String)
