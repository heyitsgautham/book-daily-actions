package com.dailypage.v2.data

import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

// Persistent settings. Mirrors localStorage keys from the Capacitor app
// where it makes sense; values that used to be implicit defaults now
// live in code constants below.

private val Context.settingsStore by preferencesDataStore(name = "settings")

object SettingsKeys {
    val ApiKey = stringPreferencesKey("gemini_api_key")
    val Theme = stringPreferencesKey("theme") // system | light | dark
    val SfxEnabled = booleanPreferencesKey("sfx_enabled")
    val ActionsPerDay = intPreferencesKey("actions_per_day")
    val NotifyEnabled = booleanPreferencesKey("notify_enabled")
    val NotifyTime = stringPreferencesKey("notify_time") // "HH:mm"
    val Onboarded = booleanPreferencesKey("onboarded")
}

enum class ThemeMode {
    SYSTEM,
    LIGHT,
    DARK;

    companion object {
        fun from(s: String?): ThemeMode = when (s?.lowercase()) {
            "light" -> LIGHT
            "dark" -> DARK
            else -> SYSTEM
        }
    }
}

data class Settings(
    val apiKey: String = "",
    val theme: ThemeMode = ThemeMode.SYSTEM,
    val sfxEnabled: Boolean = true,
    val actionsPerDay: Int = 5,
    val notifyEnabled: Boolean = false,
    val notifyTime: String = "07:00",
    val onboarded: Boolean = false
)

class SettingsRepository(private val ctx: Context) {

    val settings: Flow<Settings> = ctx.settingsStore.data.map { prefs -> prefs.toSettings() }

    suspend fun setApiKey(key: String) = ctx.settingsStore.edit { it[SettingsKeys.ApiKey] = key }

    suspend fun setTheme(mode: ThemeMode) = ctx.settingsStore.edit {
        it[SettingsKeys.Theme] = mode.name.lowercase()
    }

    suspend fun setSfxEnabled(on: Boolean) = ctx.settingsStore.edit {
        it[SettingsKeys.SfxEnabled] = on
    }

    suspend fun setActionsPerDay(n: Int) = ctx.settingsStore.edit {
        it[SettingsKeys.ActionsPerDay] = n.coerceIn(3, 10)
    }

    suspend fun setNotify(enabled: Boolean, time: String) = ctx.settingsStore.edit {
        it[SettingsKeys.NotifyEnabled] = enabled
        if (TIME_RX.matches(time)) it[SettingsKeys.NotifyTime] = time
    }

    suspend fun markOnboarded() = ctx.settingsStore.edit { it[SettingsKeys.Onboarded] = true }

    companion object {
        private val TIME_RX = Regex("\\d{2}:\\d{2}")
        val ApiKeyRx = Regex("^AIza[\\w-]{20,}$")

        fun isValidApiKey(key: String): Boolean = key.isNotBlank() && ApiKeyRx.matches(key)
    }
}

private fun Preferences.toSettings(): Settings = Settings(
    apiKey = this[SettingsKeys.ApiKey].orEmpty(),
    theme = ThemeMode.from(this[SettingsKeys.Theme]),
    sfxEnabled = this[SettingsKeys.SfxEnabled] ?: true,
    actionsPerDay = this[SettingsKeys.ActionsPerDay] ?: 5,
    notifyEnabled = this[SettingsKeys.NotifyEnabled] ?: false,
    notifyTime = this[SettingsKeys.NotifyTime] ?: "07:00",
    onboarded = this[SettingsKeys.Onboarded] ?: false
)
