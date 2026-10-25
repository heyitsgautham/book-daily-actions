package com.dailypage.v2.ui.library

import org.junit.Assert.assertEquals
import org.junit.Test

class LibraryHeadlineTest {
    @Test
    fun singleBookIsSingular() {
        assertEquals("1 book · tap to load a seed.", libraryHeadline(1))
    }

    @Test
    fun zeroAndManyArePlural() {
        assertEquals("0 books · tap to load a seed.", libraryHeadline(0))
        assertEquals("3 books · tap to load a seed.", libraryHeadline(3))
    }
}
