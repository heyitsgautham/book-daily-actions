package com.dailypage.v2.ui.stats

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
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
import com.dailypage.v2.ui.theme.LocalDailyPageTokens

@Composable
fun StatsScreen(state: StatsUiState) {
    val tokens = LocalDailyPageTokens.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(tokens.paper)
            .padding(horizontal = 20.dp)
            .padding(top = 56.dp, bottom = 24.dp)
            .testTag("stats-root"),
    ) {
        Column {
            Text("STATS", color = tokens.amber, fontSize = 11.sp, letterSpacing = 2.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Text("How you've been showing up.", color = tokens.ink, fontSize = 22.sp, fontFamily = FontFamily.Serif)
            Spacer(Modifier.height(24.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                StatCard("DONE", state.totalDone.toString(), tokens, Modifier.weight(1f).testTag("stat-done"))
                StatCard("SKIPPED", state.totalSkipped.toString(), tokens, Modifier.weight(1f).testTag("stat-skipped"))
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                StatCard("POSTPONED", state.totalPostponed.toString(), tokens, Modifier.weight(1f).testTag("stat-postponed"))
                StatCard("ACTIVE DAYS", state.activeDays.toString(), tokens, Modifier.weight(1f).testTag("stat-days"))
            }
        }
    }
}

@Composable
private fun StatCard(
    label: String,
    value: String,
    tokens: com.dailypage.v2.ui.theme.DailyPageTokens,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(tokens.paper2)
            .padding(16.dp),
    ) {
        Text(label, color = tokens.inkSoft, fontSize = 10.sp, letterSpacing = 1.5.sp)
        Spacer(Modifier.height(8.dp))
        Text(value, color = tokens.ink, fontSize = 32.sp, fontFamily = FontFamily.Serif)
    }
}
