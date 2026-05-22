package com.dailypage.v2

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { DailyPageTheme { ScaffoldScreen() } }
    }
}

@Composable
fun DailyPageTheme(content: @Composable () -> Unit) {
    MaterialTheme(content = content)
}

@Composable
fun ScaffoldScreen() {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFF5EFE3))
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .padding(24.dp),
    ) {
        Column(modifier = Modifier.align(Alignment.Center)) {
            Text(
                text = stringResource(R.string.greeting_eyebrow),
                color = Color(0xFFC8551E),
                fontSize = 11.sp,
                modifier = Modifier.testTag("eyebrow"),
            )
            Text(
                text = stringResource(R.string.greeting_title),
                color = Color(0xFF14110E),
                fontSize = 28.sp,
                modifier = Modifier.padding(top = 12.dp).testTag("title"),
            )
            Text(
                text = stringResource(R.string.greeting_body),
                color = Color(0xFF6B6258),
                fontSize = 15.sp,
                modifier = Modifier.padding(top = 8.dp).testTag("body"),
            )
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun ScaffoldPreview() {
    DailyPageTheme { ScaffoldScreen() }
}
