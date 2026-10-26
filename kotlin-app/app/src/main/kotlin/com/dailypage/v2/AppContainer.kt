package com.dailypage.v2

import android.content.Context
import com.dailypage.v2.data.PlanRepository
import com.dailypage.v2.data.SeedLoader
import com.dailypage.v2.data.SettingsRepository
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.rag.GeminiClient
import com.dailypage.v2.rag.PlanGenerator
import kotlinx.coroutines.flow.MutableStateFlow

// Hand-rolled DI — small app, no need for Hilt yet. AppContainer is created
// once per process from DailyPageApp and held by MainActivity.

class AppContainer(ctx: Context) {
    val settings = SettingsRepository(ctx.applicationContext)
    val db = DailyPageDb.get(ctx)
    val seedLoader = SeedLoader(ctx.applicationContext, db)

    // API key as MutableStateFlow so GeminiClient reads the latest at call
    // time without rebuilding. Kept in sync from the settings stream.
    private val apiKey = MutableStateFlow("")
    val gemini = GeminiClient(apiKey = { apiKey.value })
    val planGenerator = PlanGenerator(gemini)
    val planRepo = PlanRepository(db, planGenerator)

    fun setApiKey(key: String) {
        apiKey.value = key
    }
}
