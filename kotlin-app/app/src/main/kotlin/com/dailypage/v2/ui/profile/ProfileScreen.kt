package com.dailypage.v2.ui.profile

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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailypage.v2.data.ThemeMode
import com.dailypage.v2.ui.theme.LocalDailyPageTokens

@Composable
fun ProfileScreen(state: ProfileUiState, vm: ProfileViewModel) {
    val tokens = LocalDailyPageTokens.current
    val ctx = LocalContext.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(tokens.paper)
            .padding(horizontal = 20.dp)
            .padding(top = 56.dp, bottom = 24.dp)
            .testTag("profile-root")
    ) {
        Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
            Text("PROFILE", color = tokens.amber, fontSize = 11.sp, letterSpacing = 2.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Text("Your settings.", color = tokens.ink, fontSize = 22.sp, fontFamily = FontFamily.Serif)
            Spacer(Modifier.height(20.dp))

            Card(tokens) {
                Eyebrow("GEMINI API KEY", tokens)
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = state.apiKeyDraft,
                    onValueChange = vm::editApiKey,
                    modifier = Modifier.fillMaxWidth().testTag("api-key-input"),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = tokens.amber,
                        unfocusedBorderColor = tokens.rule,
                        cursorColor = tokens.amber
                    ),
                    textStyle = TextStyle(color = tokens.ink, fontSize = 14.sp),
                    // Masked like a password, and typed with a password
                    // keyboard so the IME neither suggests nor learns the key.
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Password,
                        autoCorrectEnabled = false
                    )
                )
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = vm::saveApiKey,
                    colors = ButtonDefaults.buttonColors(containerColor = tokens.amber, contentColor = tokens.paper),
                    modifier = Modifier.testTag("save-api-key")
                ) { Text("Save") }
                state.message?.let {
                    Spacer(Modifier.height(8.dp))
                    Text(it, color = tokens.inkSoft, fontSize = 12.sp, modifier = Modifier.testTag("api-msg"))
                }
            }

            Spacer(Modifier.height(12.dp))

            Card(tokens) {
                Eyebrow("DAILY PLAN", tokens)
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Actions per day", color = tokens.ink, fontSize = 15.sp)
                        Text(
                            "Effective tomorrow.",
                            color = tokens.inkSoft,
                            fontSize = 12.sp
                        )
                    }
                    Text(
                        state.settings.actionsPerDay.toString(),
                        color = tokens.amber,
                        fontSize = 26.sp,
                        fontFamily = FontFamily.Serif,
                        modifier = Modifier.testTag("apd-value")
                    )
                }
                Slider(
                    value = state.settings.actionsPerDay.toFloat(),
                    onValueChange = { vm.setActionsPerDay(it.toInt()) },
                    valueRange = 3f..10f,
                    steps = 6,
                    colors = SliderDefaults.colors(
                        thumbColor = tokens.amber,
                        activeTrackColor = tokens.amber,
                        inactiveTrackColor = tokens.rule
                    ),
                    modifier = Modifier.testTag("apd-slider")
                )
            }

            Spacer(Modifier.height(12.dp))

            Card(tokens) {
                Eyebrow("MORNING NOTIFICATION", tokens)
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Daily reminder", color = tokens.ink, fontSize = 15.sp)
                        Text("Fires at ${state.settings.notifyTime}.", color = tokens.inkSoft, fontSize = 12.sp)
                    }
                    Switch(
                        checked = state.settings.notifyEnabled,
                        onCheckedChange = { vm.setNotify(it, state.settings.notifyTime, ctx) },
                        colors = SwitchDefaults.colors(checkedTrackColor = tokens.moss),
                        modifier = Modifier.testTag("notify-toggle")
                    )
                }
            }

            Spacer(Modifier.height(12.dp))

            Card(tokens) {
                Eyebrow("SETTINGS", tokens)
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Sound effects", color = tokens.ink, fontSize = 15.sp)
                        Text("Subtle synth feedback for taps.", color = tokens.inkSoft, fontSize = 12.sp)
                    }
                    Switch(
                        checked = state.settings.sfxEnabled,
                        onCheckedChange = vm::toggleSfx,
                        colors = SwitchDefaults.colors(checkedTrackColor = tokens.moss),
                        modifier = Modifier.testTag("sfx-toggle")
                    )
                }
                Spacer(Modifier.height(12.dp))
                Text("Theme", color = tokens.ink, fontSize = 15.sp)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ThemeChip("System", state.settings.theme == ThemeMode.SYSTEM, tokens) { vm.setTheme(ThemeMode.SYSTEM) }
                    ThemeChip("Light", state.settings.theme == ThemeMode.LIGHT, tokens) { vm.setTheme(ThemeMode.LIGHT) }
                    ThemeChip("Dark", state.settings.theme == ThemeMode.DARK, tokens) { vm.setTheme(ThemeMode.DARK) }
                }
            }
        }
    }
}

@Composable
private fun Card(tokens: com.dailypage.v2.ui.theme.DailyPageTokens, content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(tokens.paper2)
            .padding(16.dp)
    ) { content() }
}

@Composable
private fun Eyebrow(label: String, tokens: com.dailypage.v2.ui.theme.DailyPageTokens) {
    Text(label, color = tokens.amber, fontSize = 11.sp, letterSpacing = 1.5.sp, fontWeight = FontWeight.Bold)
}

@Composable
private fun ThemeChip(label: String, selected: Boolean, tokens: com.dailypage.v2.ui.theme.DailyPageTokens, onClick: () -> Unit) {
    Text(
        text = label,
        color = if (selected) tokens.paper else tokens.ink,
        fontSize = 12.sp,
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(if (selected) tokens.amber else tokens.paper3)
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 8.dp)
            .testTag("theme-$label")
    )
}
