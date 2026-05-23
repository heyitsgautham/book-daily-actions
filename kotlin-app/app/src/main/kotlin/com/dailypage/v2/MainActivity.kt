package com.dailypage.v2

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import com.dailypage.v2.ui.RootNav
import com.dailypage.v2.ui.theme.DailyPageTheme
import com.dailypage.v2.ui.theme.LocalDailyPageTokens
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as DailyPageApp).container

        // First-run: load seeds + roll up yesterday on a background scope.
        CoroutineScope(Dispatchers.IO).launch {
            container.seedLoader.loadAll()
            container.planRepo.rollupYesterday()
        }

        setContent {
            DailyPageTheme {
                val tokens = LocalDailyPageTokens.current
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(tokens.paper)
                        .windowInsetsPadding(WindowInsets.safeDrawing)
                        .testTag("root"),
                ) {
                    RootNav(container)
                }
            }
        }
    }
}
