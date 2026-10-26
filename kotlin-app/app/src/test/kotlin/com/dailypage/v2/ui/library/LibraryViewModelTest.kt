package com.dailypage.v2.ui.library

import app.cash.turbine.test
import com.dailypage.v2.data.SeedLoader
import com.dailypage.v2.data.db.BookDao
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.Book
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.every
import io.mockk.mockk
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LibraryViewModelTest {
    private val artOfWar = Book(id = "seed-aow", title = "The Art of War", author = "Sun Tzu", pages = 60, seedSlug = "art-of-war")
    private val books = MutableStateFlow(listOf(artOfWar))
    private val db = mockk<DailyPageDb>()
    private val bookDao = mockk<BookDao>()
    private val seedLoader = mockk<SeedLoader>()

    private fun seed(slug: String) = SeedLoader.SeedManifestEntry(
        slug = slug,
        title = slug,
        author = "",
        pages = 1,
        chunkCount = 1,
        coverPath = "",
        seedPath = "assets/seeds/$slug.json"
    )

    @Before fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        every { db.bookDao() } returns bookDao
        every { bookDao.all() } returns books
        coEvery { bookDao.delete(any()) } answers { books.value = books.value.filterNot { it.id == firstArg<String>() } }
        every { seedLoader.manifest() } returns listOf(seed("art-of-war"), seed("meditations"))
    }

    @After fun tearDown() = Dispatchers.resetMain()

    @Test fun offers_only_the_seeds_not_already_on_the_shelf() = runTest {
        val vm = LibraryViewModel(db, seedLoader)
        vm.state.test {
            val state = expectMostRecentItem()
            assertEquals(listOf(artOfWar), state.books)
            assertEquals(listOf("meditations"), state.availableSeeds.map { it.slug })
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test fun a_manifest_that_cannot_be_read_offers_no_seeds() = runTest {
        every { seedLoader.manifest() } throws IllegalStateException("missing asset")
        val vm = LibraryViewModel(db, seedLoader)
        vm.state.test {
            assertEquals(emptyList<SeedLoader.SeedManifestEntry>(), expectMostRecentItem().availableSeeds)
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test fun loading_a_seed_says_whether_it_was_added() = runTest {
        coEvery { seedLoader.loadOne("meditations") } returns true
        coEvery { seedLoader.loadOne("art-of-war") } returns false
        val vm = LibraryViewModel(db, seedLoader)
        vm.state.test {
            expectMostRecentItem()
            vm.loadSeed("meditations")
            val added = expectMostRecentItem()
            assertEquals("Added.", added.message)
            assertFalse(added.loading)
            vm.loadSeed("art-of-war")
            assertEquals("Already in library.", expectMostRecentItem().message)
            vm.clearMessage()
            assertNull(expectMostRecentItem().message)
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test fun removing_a_book_deletes_it_and_offers_its_seed_again() = runTest {
        val vm = LibraryViewModel(db, seedLoader)
        vm.state.test {
            expectMostRecentItem()
            vm.removeBook(artOfWar)
            val state = expectMostRecentItem()
            assertEquals("Removed The Art of War.", state.message)
            assertEquals(emptyList<Book>(), state.books)
            assertEquals(listOf("art-of-war", "meditations"), state.availableSeeds.map { it.slug })
            cancelAndIgnoreRemainingEvents()
        }
        coVerify { bookDao.delete("seed-aow") }
    }
}
