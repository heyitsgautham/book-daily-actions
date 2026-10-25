package com.dailypage.v2.ui.library

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailypage.v2.data.model.Book
import com.dailypage.v2.ui.theme.LocalDailyPageTokens

@Composable
fun LibraryScreen(state: LibraryUiState, vm: LibraryViewModel) {
    val tokens = LocalDailyPageTokens.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(tokens.paper)
            .padding(horizontal = 20.dp)
            .padding(top = 56.dp, bottom = 24.dp)
            .testTag("library-root"),
    ) {
        Column {
            Text("LIBRARY", color = tokens.amber, fontSize = 11.sp, letterSpacing = 2.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Text(
                text = libraryHeadline(state.books.size),
                color = tokens.ink,
                fontSize = 22.sp,
                fontFamily = FontFamily.Serif,
            )
            Spacer(Modifier.height(20.dp))
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(state.books, key = { it.id }) { book ->
                    BookRow(book, tokens, onRemove = { vm.removeBook(book) })
                }
                if (state.availableSeeds.isNotEmpty()) {
                    item {
                        Spacer(Modifier.height(16.dp))
                        Text("ADD FROM SEEDS", color = tokens.amber, fontSize = 11.sp, letterSpacing = 2.sp)
                    }
                    items(state.availableSeeds, key = { it.slug }) { seed ->
                        SeedRow(
                            title = seed.title,
                            author = seed.author,
                            chunkCount = seed.chunkCount,
                            tokens = tokens,
                            onClick = { vm.loadSeed(seed.slug) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun BookRow(
    book: Book,
    tokens: com.dailypage.v2.ui.theme.DailyPageTokens,
    onRemove: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(tokens.paper2)
            .padding(14.dp)
            .testTag("book-row-${book.id}"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(book.title, color = tokens.ink, fontSize = 16.sp, fontFamily = FontFamily.Serif)
            Text(
                text = "${book.author} · ${book.chunkCount} passages",
                color = tokens.inkSoft,
                fontSize = 12.sp,
            )
        }
        IconButton(onClick = onRemove, modifier = Modifier.testTag("remove-${book.id}")) {
            Icon(Icons.Outlined.Delete, contentDescription = "Remove", tint = tokens.inkSoft)
        }
    }
}

@Composable
private fun SeedRow(
    title: String,
    author: String,
    chunkCount: Int,
    tokens: com.dailypage.v2.ui.theme.DailyPageTokens,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(tokens.paper3)
            .clickable { onClick() }
            .padding(14.dp)
            .testTag("seed-row-$title"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, color = tokens.ink, fontSize = 16.sp, fontFamily = FontFamily.Serif)
            Text("$author · $chunkCount passages", color = tokens.inkSoft, fontSize = 12.sp)
        }
        Icon(Icons.Outlined.Add, contentDescription = "Add", tint = tokens.amber)
    }
}

internal fun libraryHeadline(bookCount: Int): String {
    val books = if (bookCount == 1) "1 book" else "$bookCount books"
    return "$books · tap to load a seed."
}
