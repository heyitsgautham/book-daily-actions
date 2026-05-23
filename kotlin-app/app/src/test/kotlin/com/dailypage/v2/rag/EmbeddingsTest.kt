package com.dailypage.v2.rag

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EmbeddingsTest {
    @Test fun pack_unpack_roundtrip() {
        val v = floatArrayOf(0.1f, -0.5f, 0.0f, 12.5f, -3.14f)
        val out = Embeddings.unpack(Embeddings.pack(v))
        assertArrayEquals(v, out, 1e-6f)
    }

    @Test fun cosine_identical_is_one() {
        val v = floatArrayOf(1f, 2f, 3f)
        assertEquals(1.0f, Embeddings.cosine(v, v), 1e-6f)
    }

    @Test fun cosine_orthogonal_is_zero() {
        val a = floatArrayOf(1f, 0f, 0f)
        val b = floatArrayOf(0f, 1f, 0f)
        assertEquals(0.0f, Embeddings.cosine(a, b), 1e-6f)
    }

    @Test fun cosine_opposite_is_negative_one() {
        val v = floatArrayOf(1f, 0f, 0f)
        val w = floatArrayOf(-1f, 0f, 0f)
        assertEquals(-1.0f, Embeddings.cosine(v, w), 1e-6f)
    }

    @Test fun cosine_zero_vector_returns_zero_not_nan() {
        val a = floatArrayOf(0f, 0f, 0f)
        val b = floatArrayOf(1f, 2f, 3f)
        val r = Embeddings.cosine(a, b)
        assertTrue(!r.isNaN())
        assertEquals(0.0f, r, 1e-6f)
    }
}
