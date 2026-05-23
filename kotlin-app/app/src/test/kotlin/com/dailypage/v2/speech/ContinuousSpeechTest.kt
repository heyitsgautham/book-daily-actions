package com.dailypage.v2.speech

import android.speech.SpeechRecognizer
import org.junit.Assert.assertEquals
import org.junit.Test

// Pure-logic tests for ContinuousSpeech: error classification and
// emulator detection helpers. The listener wiring itself is exercised
// by Espresso integration tests on emulator (where startListening
// actually fires) — Robolectric's ShadowSpeechRecognizer trigger
// callbacks are flaky across versions, so kept out of the JVM layer.

class ContinuousSpeechTest {

    @Test fun network_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.NETWORK,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_NETWORK),
        )
        assertEquals(
            ContinuousSpeech.ErrorKind.NETWORK,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_NETWORK_TIMEOUT),
        )
    }

    @Test fun no_match_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.NO_MATCH,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_NO_MATCH),
        )
    }

    @Test fun timeout_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.TIMEOUT,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_SPEECH_TIMEOUT),
        )
    }

    @Test fun permission_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.PERMISSION,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS),
        )
    }

    @Test fun audio_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.AUDIO,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_AUDIO),
        )
    }

    @Test fun server_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.SERVER,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_SERVER),
        )
    }

    @Test fun busy_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.BUSY,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_RECOGNIZER_BUSY),
        )
    }

    @Test fun client_error_classified() {
        assertEquals(
            ContinuousSpeech.ErrorKind.CLIENT,
            ContinuousSpeech.ErrorKind.from(SpeechRecognizer.ERROR_CLIENT),
        )
    }

    @Test fun unknown_error_falls_through_to_other() {
        assertEquals(ContinuousSpeech.ErrorKind.OTHER, ContinuousSpeech.ErrorKind.from(9999))
    }
}
