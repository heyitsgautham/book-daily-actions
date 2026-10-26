package com.dailypage.v2.ui.today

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
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailypage.v2.data.model.Book
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import com.dailypage.v2.ui.theme.LocalDailyPageTokens

@Composable
fun TodayScreen(state: TodayUiState, vm: TodayViewModel) {
    val tokens = LocalDailyPageTokens.current
    var voiceOpen by remember { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }
    // "Done.", "Moved to tomorrow." and the like: show each once, then clear it.
    LaunchedEffect(state.toast) {
        val message = state.toast ?: return@LaunchedEffect
        snackbar.showSnackbar(message)
        vm.clearToast()
    }
    if (voiceOpen) {
        VoiceSheet(
            onDismiss = { voiceOpen = false },
            onSubmit = { vm.submitTranscript(it) },
            actionsPerDay = state.actionsPerDay
        )
    }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(tokens.paper)
            .padding(horizontal = 20.dp)
            .padding(top = 56.dp, bottom = 24.dp)
            .testTag("today-root")
    ) {
        Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "TODAY",
                    color = tokens.amber,
                    fontSize = 11.sp,
                    letterSpacing = 2.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.testTag("eyebrow")
                )
                Spacer(Modifier.weight(1f))
                if (state.streak > 0) {
                    Text(
                        text = if (state.graceUsed) "${state.streak}d · grace" else "${state.streak}d",
                        color = tokens.inkSoft,
                        fontSize = 11.sp,
                        modifier = Modifier.testTag("streak-chip")
                    )
                }
            }
            Spacer(Modifier.height(6.dp))
            Text(
                text = when {
                    state.generating -> "Curating…"
                    state.items.isEmpty() -> "Tell me about your day."
                    else -> "${state.items.size} small actions. Do what you can."
                },
                color = tokens.ink,
                fontSize = 26.sp,
                fontFamily = FontFamily.Serif,
                modifier = Modifier.testTag("title")
            )

            Spacer(Modifier.height(20.dp))

            when {
                state.generating -> CenteredSpinner(tokens.ink)

                state.items.isEmpty() && !state.hasIndexedBooks -> EmptyState(
                    hint = "Onboarding seeds haven't loaded yet, or you haven't added a book.",
                    tokens = tokens
                )

                state.items.isEmpty() -> RoutineForm(
                    onSubmit = vm::submitTranscript,
                    onOpenVoice = { voiceOpen = true },
                    tokens = tokens,
                    actionsPerDay = state.actionsPerDay
                )

                else -> state.items.forEach { item ->
                    PlanCard(
                        item = item,
                        book = state.booksById[item.bookId],
                        tokens = tokens,
                        onDone = { vm.markStatus(item, PlanItemStatus.DONE) },
                        onSkip = { vm.markStatus(item, PlanItemStatus.SKIPPED) },
                        onPostpone = { vm.markStatus(item, PlanItemStatus.POSTPONED) },
                        onRegen = { vm.regenerate(item) }
                    )
                    Spacer(Modifier.height(14.dp))
                }
            }

            state.error?.let {
                Spacer(Modifier.height(8.dp))
                Text(
                    text = it,
                    color = tokens.crimson,
                    fontSize = 13.sp,
                    modifier = Modifier.testTag("error-banner")
                )
            }
        }
        SnackbarHost(
            hostState = snackbar,
            modifier = Modifier.align(Alignment.BottomCenter).testTag("toast")
        ) { data ->
            Snackbar(snackbarData = data, containerColor = tokens.ink, contentColor = tokens.paper)
        }
    }
}

@Composable
private fun CenteredSpinner(color: androidx.compose.ui.graphics.Color) {
    Box(Modifier.fillMaxWidth().padding(40.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = color, modifier = Modifier.testTag("loading"))
    }
}

@Composable
private fun EmptyState(hint: String, tokens: com.dailypage.v2.ui.theme.DailyPageTokens) {
    Column {
        Text(text = hint, color = tokens.inkSoft, fontSize = 14.sp, modifier = Modifier.testTag("empty-hint"))
    }
}

@Composable
private fun RoutineForm(
    onSubmit: (String) -> Unit,
    onOpenVoice: () -> Unit,
    tokens: com.dailypage.v2.ui.theme.DailyPageTokens,
    actionsPerDay: Int
) {
    // Saveable, so a rotation does not throw away what the user typed.
    var transcript by rememberSaveable { mutableStateOf("") }
    Column {
        Text(
            text = "Type a sentence or two about today. " +
                "We'll pull $actionsPerDay actions from your books.",
            color = tokens.inkSoft,
            fontSize = 14.sp
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = transcript,
            onValueChange = { transcript = it },
            modifier = Modifier.fillMaxWidth().testTag("routine-input"),
            minLines = 3,
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = tokens.amber,
                unfocusedBorderColor = tokens.rule,
                cursorColor = tokens.amber
            ),
            textStyle = TextStyle(color = tokens.ink, fontSize = 15.sp)
        )
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = { onSubmit(transcript) },
                colors = ButtonDefaults.buttonColors(containerColor = tokens.amber, contentColor = tokens.paper),
                modifier = Modifier.testTag("submit-routine")
            ) { Text("Curate my $actionsPerDay actions") }
            Button(
                onClick = onOpenVoice,
                colors = ButtonDefaults.outlinedButtonColors(contentColor = tokens.amber),
                modifier = Modifier.testTag("open-voice")
            ) { Text("🎤 Speak") }
        }
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = { onSubmit("") },
            colors = ButtonDefaults.outlinedButtonColors(contentColor = tokens.ink),
            modifier = Modifier.testTag("surprise-me")
        ) {
            Text("Surprise me instead")
        }
    }
}

@Composable
private fun PlanCard(
    item: PlanItem,
    book: Book?,
    tokens: com.dailypage.v2.ui.theme.DailyPageTokens,
    onDone: () -> Unit,
    onSkip: () -> Unit,
    onPostpone: () -> Unit,
    onRegen: () -> Unit
) {
    val done = item.status == PlanItemStatus.DONE
    val skipped = item.status == PlanItemStatus.SKIPPED
    val postponed = item.status == PlanItemStatus.POSTPONED
    var quoteExpanded by remember { mutableStateOf(false) }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(tokens.paper2)
            .padding(18.dp)
            .testTag("plan-card-${item.orderIndex}")
    ) {
        Text(
            text = "${book?.title ?: "Unknown"} · p.${item.page}",
            color = tokens.inkSoft,
            fontSize = 11.sp,
            letterSpacing = 1.sp
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = item.action,
            // Any answered card fades, so the pending ones stand out.
            color = if (done || skipped || postponed) tokens.inkSoft else tokens.ink,
            fontSize = 17.sp,
            fontFamily = FontFamily.Serif,
            textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None,
            modifier = Modifier.testTag("plan-action-${item.orderIndex}")
        )
        Spacer(Modifier.height(10.dp))
        Text(
            text = if (quoteExpanded) {
                item.sourceQuote
            } else {
                item.sourceQuote.take(80) + if (item.sourceQuote.length > 80) "…" else ""
            },
            color = tokens.inkSoft,
            fontSize = 12.sp,
            modifier = Modifier
                .clickable { quoteExpanded = !quoteExpanded }
                .testTag("plan-quote-${item.orderIndex}")
        )
        Spacer(Modifier.height(12.dp))
        Row(
            // Pull the first 48dp touch target back so its 40dp circle lines
            // up with the text above.
            modifier = Modifier.offset(x = (-4).dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            CircleAction(label = "Done", color = if (done) tokens.moss else tokens.rule, onClick = onDone) {
                Icon(Icons.Outlined.Check, contentDescription = "Done", tint = if (done) tokens.paper else tokens.ink)
            }
            CircleAction(label = "Skip", color = if (skipped) tokens.crimson else tokens.rule, onClick = onSkip) {
                Icon(Icons.Outlined.Close, contentDescription = "Skip", tint = if (skipped) tokens.paper else tokens.ink)
            }
            CircleAction(label = "Postpone", color = if (postponed) tokens.amber else tokens.rule, onClick = onPostpone) {
                Icon(Icons.Outlined.Schedule, contentDescription = "Postpone", tint = if (postponed) tokens.paper else tokens.ink)
            }
            CircleAction(label = "Regen", color = tokens.rule, onClick = onRegen) {
                Icon(Icons.Outlined.Refresh, contentDescription = "Regen", tint = tokens.ink)
            }
        }
    }
}

// A 40dp tinted circle inside IconButton's 48dp touch target. Drawing the
// circle on the IconButton itself let the touch targets' padding swallow the
// row's spacing, so the four circles touched each other.
@Composable
private fun CircleAction(label: String, color: androidx.compose.ui.graphics.Color, onClick: () -> Unit, content: @Composable () -> Unit) {
    IconButton(onClick = onClick, modifier = Modifier.size(48.dp).testTag("action-$label")) {
        Box(
            modifier = Modifier.size(40.dp).clip(CircleShape).background(color),
            contentAlignment = Alignment.Center
        ) { content() }
    }
}
