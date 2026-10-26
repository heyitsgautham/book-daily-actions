package com.dailypage.v2.ui.today

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MicOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.dailypage.v2.speech.ContinuousSpeech
import com.dailypage.v2.ui.theme.LocalDailyPageTokens

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun VoiceSheet(onDismiss: () -> Unit, onSubmit: (String) -> Unit, actionsPerDay: Int) {
    val tokens = LocalDailyPageTokens.current
    val ctx = LocalContext.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val speech = remember { ContinuousSpeech.create(ctx) }
    var transcript by remember { mutableStateOf("") }
    var listening by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("Tap to start") }
    var permissionGranted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED
        )
    }
    val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        permissionGranted = it
        if (!it) status = "Microphone permission denied — type instead."
    }

    DisposableEffect(Unit) { onDispose { speech.destroy() } }

    ModalBottomSheet(
        onDismissRequest = {
            speech.destroy()
            onDismiss()
        },
        sheetState = sheetState,
        containerColor = tokens.paper,
        modifier = Modifier.testTag("voice-sheet")
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Text("MORNING · ROUTINE", color = tokens.amber, fontSize = 10.sp, letterSpacing = 2.sp)
            Spacer(Modifier.height(8.dp))
            Text("What does today look like?", color = tokens.ink, fontSize = 22.sp, fontFamily = FontFamily.Serif)
            Spacer(Modifier.height(20.dp))

            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                IconButton(
                    onClick = {
                        if (!permissionGranted) {
                            permLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            return@IconButton
                        }
                        if (listening) {
                            speech.stop()
                            listening = false
                            status = "Stopped."
                        } else {
                            transcript = ""
                            listening = true
                            status = "Listening…"
                            speech.start(object : ContinuousSpeech.Callback {
                                override fun onPartial(text: String) {
                                    transcript = text
                                }
                                override fun onFinal(text: String) {
                                    transcript = text
                                }
                                override fun onError(code: Int) {
                                    status = "Speech error (${ContinuousSpeech.ErrorKind.from(code)})"
                                }
                                override fun onReady() {
                                    status = "Listening…"
                                }
                                override fun onEndOfSpeech() {}
                            })
                        }
                    },
                    modifier = Modifier
                        .size(72.dp)
                        .clip(CircleShape)
                        .background(if (listening) tokens.crimson else tokens.amber)
                        .testTag("voice-mic")
                ) {
                    Icon(
                        if (listening) Icons.Outlined.MicOff else Icons.Outlined.Mic,
                        contentDescription = if (listening) "Stop" else "Start",
                        tint = tokens.paper
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
            Text(
                status,
                color = tokens.inkSoft,
                fontSize = 12.sp,
                modifier = Modifier.fillMaxWidth().testTag("voice-status")
            )
            Spacer(Modifier.height(16.dp))
            OutlinedTextField(
                value = transcript,
                onValueChange = { transcript = it },
                modifier = Modifier.fillMaxWidth().testTag("voice-transcript"),
                placeholder = { Text("…or type it") },
                minLines = 3,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = tokens.amber,
                    unfocusedBorderColor = tokens.rule,
                    cursorColor = tokens.amber
                ),
                textStyle = TextStyle(color = tokens.ink, fontSize = 14.sp)
            )
            Spacer(Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        speech.stop()
                        onSubmit(transcript)
                        onDismiss()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = tokens.amber, contentColor = tokens.paper),
                    modifier = Modifier.weight(1f).testTag("voice-go")
                ) { Text("Curate my $actionsPerDay actions") }
            }
            Spacer(Modifier.height(8.dp))
            Button(
                onClick = {
                    speech.stop()
                    onSubmit("") // empty → "Surprise me" path in PlanGenerator
                    onDismiss()
                },
                colors = ButtonDefaults.outlinedButtonColors(contentColor = tokens.ink),
                modifier = Modifier.fillMaxWidth().testTag("voice-surprise")
            ) { Text("Surprise me instead") }
        }
    }
}
