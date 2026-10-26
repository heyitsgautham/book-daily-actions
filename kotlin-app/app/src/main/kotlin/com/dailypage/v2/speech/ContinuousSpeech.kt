package com.dailypage.v2.speech

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.util.Locale

// Wraps Android's SpeechRecognizer with continuous-listening semantics:
// auto-restart on END_OF_SPEECH until stop() is called, merge partial +
// final results into a single buffer the caller can observe.
//
// Runtime emulator fallback: createOnDeviceSpeechRecognizer requires the
// Google on-device speech model which the emulator system image does NOT
// ship. The factory detects emulator builds and falls back to the network
// recognizer (which works in Google Play emulator images with internet).

class ContinuousSpeech private constructor(
    private val ctx: Context,
    private val recognizer: SpeechRecognizer,
    private val onDevice: Boolean
) {
    interface Callback {
        fun onPartial(text: String)
        fun onFinal(text: String)
        fun onError(code: Int)
        fun onReady()
        fun onEndOfSpeech()
    }

    enum class ErrorKind {
        NETWORK,
        NO_MATCH,
        AUDIO,
        SERVER,
        TIMEOUT,
        BUSY,
        PERMISSION,
        CLIENT,
        OTHER;

        companion object {
            fun from(code: Int): ErrorKind = when (code) {
                SpeechRecognizer.ERROR_NETWORK,
                SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> NETWORK

                SpeechRecognizer.ERROR_NO_MATCH -> NO_MATCH

                SpeechRecognizer.ERROR_AUDIO -> AUDIO

                SpeechRecognizer.ERROR_SERVER -> SERVER

                SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> TIMEOUT

                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> BUSY

                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> PERMISSION

                SpeechRecognizer.ERROR_CLIENT -> CLIENT

                else -> OTHER
            }
        }
    }

    @Volatile private var stopRequested = false

    @Volatile private var aggregatedFinal: String = ""

    fun start(cb: Callback) {
        stopRequested = false
        aggregatedFinal = ""
        recognizer.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {
                cb.onReady()
            }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {
                cb.onEndOfSpeech()
            }
            override fun onPartialResults(partial: Bundle?) {
                val text = partial?.firstResult().orEmpty()
                if (text.isNotEmpty()) cb.onPartial("$aggregatedFinal $text".trim())
            }
            override fun onResults(results: Bundle?) {
                val text = results?.firstResult().orEmpty()
                if (text.isNotEmpty()) {
                    aggregatedFinal = "$aggregatedFinal $text".trim()
                    cb.onFinal(aggregatedFinal)
                }
                if (!stopRequested) maybeRestart(cb)
            }
            override fun onError(error: Int) {
                val kind = ErrorKind.from(error)
                cb.onError(error)
                if (!stopRequested && (kind == ErrorKind.NO_MATCH || kind == ErrorKind.TIMEOUT)) {
                    maybeRestart(cb)
                }
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        recognizer.startListening(intent())
    }

    fun stop() {
        stopRequested = true
        runCatching { recognizer.stopListening() }
    }

    fun destroy() {
        stopRequested = true
        runCatching { recognizer.destroy() }
    }

    fun aggregatedTranscript(): String = aggregatedFinal

    private fun maybeRestart(cb: Callback) {
        if (stopRequested) return
        try {
            recognizer.cancel()
            recognizer.startListening(intent())
        } catch (e: Exception) {
            cb.onError(SpeechRecognizer.ERROR_CLIENT)
        }
    }

    private fun intent(): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toString())
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        if (onDevice && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        }
    }

    companion object {
        fun isEmulator(): Boolean {
            val fp = Build.FINGERPRINT.orEmpty().lowercase()
            return fp.contains("generic") || fp.contains("emulator") ||
                Build.HARDWARE == "ranchu" || Build.HARDWARE == "goldfish" ||
                Build.MODEL.contains("Emulator")
        }

        fun create(ctx: Context): ContinuousSpeech {
            val canOnDevice = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                !isEmulator() &&
                runCatching { SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx) }.getOrDefault(false)
            val rec = if (canOnDevice) {
                SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
            } else {
                SpeechRecognizer.createSpeechRecognizer(ctx)
            }
            return ContinuousSpeech(ctx, rec, canOnDevice)
        }

        // Test-only injection: build a wrapper around an existing recognizer
        // (e.g. one from Robolectric's ShadowSpeechRecognizer).
        fun forTesting(ctx: Context, recognizer: SpeechRecognizer): ContinuousSpeech = ContinuousSpeech(ctx, recognizer, onDevice = false)
    }
}

private fun Bundle.firstResult(): String = getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
