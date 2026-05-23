package com.dailypage.v2.ui.library

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dailypage.v2.data.SeedLoader
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.Book
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class LibraryUiState(
    val books: List<Book> = emptyList(),
    val availableSeeds: List<SeedLoader.SeedManifestEntry> = emptyList(),
    val loading: Boolean = false,
    val message: String? = null,
)

class LibraryViewModel(
    private val db: DailyPageDb,
    private val seedLoader: SeedLoader,
) : ViewModel() {

    private val _loading = MutableStateFlow(false)
    private val _message = MutableStateFlow<String?>(null)
    private val _availableSeeds = MutableStateFlow<List<SeedLoader.SeedManifestEntry>>(emptyList())

    init {
        _availableSeeds.value = runCatching { seedLoader.manifest() }.getOrDefault(emptyList())
    }

    val state: StateFlow<LibraryUiState> = combine(
        db.bookDao().all(),
        _loading,
        _message,
        _availableSeeds,
    ) { books, loading, msg, seeds ->
        val owned = books.mapNotNull { it.seedSlug }.toSet()
        LibraryUiState(
            books = books,
            availableSeeds = seeds.filterNot { owned.contains(it.slug) },
            loading = loading,
            message = msg,
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), LibraryUiState())

    fun loadSeed(slug: String) = viewModelScope.launch {
        _loading.value = true
        val ok = seedLoader.loadOne(slug)
        _loading.value = false
        _message.value = if (ok) "Added." else "Already in library."
    }

    fun removeBook(book: Book) = viewModelScope.launch {
        db.bookDao().delete(book.id)
        _message.value = "Removed ${book.title}."
    }

    fun clearMessage() { _message.value = null }
}
