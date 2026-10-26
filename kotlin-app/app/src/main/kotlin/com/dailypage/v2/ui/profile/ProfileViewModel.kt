package com.dailypage.v2.ui.profile

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dailypage.v2.AppContainer
import com.dailypage.v2.data.Settings
import com.dailypage.v2.data.SettingsRepository
import com.dailypage.v2.data.ThemeMode
import com.dailypage.v2.notifications.MorningReminder
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class ProfileUiState(
    val settings: Settings = Settings(),
    val apiKeyDraft: String = "",
    val apiKeyValid: Boolean = false,
    val message: String? = null
)

class ProfileViewModel(private val settings: SettingsRepository, private val container: AppContainer) : ViewModel() {

    // Null until the user types, so the field shows the stored key. An empty
    // string is a real edit: the user cleared the field to type a new key.
    private val _draft = MutableStateFlow<String?>(null)
    private val _message = MutableStateFlow<String?>(null)

    val state: StateFlow<ProfileUiState> = combine(
        settings.settings,
        _draft,
        _message
    ) { s, draft, msg ->
        // Push the stored API key into AppContainer so Gemini calls see it.
        container.setApiKey(s.apiKey)
        ProfileUiState(
            settings = s,
            apiKeyDraft = draft ?: s.apiKey,
            apiKeyValid = SettingsRepository.isValidApiKey(draft ?: s.apiKey),
            message = msg
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ProfileUiState())

    fun editApiKey(s: String) {
        _draft.value = s
    }

    fun saveApiKey() = viewModelScope.launch {
        // Saving without an edit keeps the stored key.
        val key = (_draft.value ?: settings.settings.first().apiKey).trim()
        if (!SettingsRepository.isValidApiKey(key)) {
            _message.value = "API key looks invalid."
            return@launch
        }
        settings.setApiKey(key)
        container.setApiKey(key)
        _draft.value = null
        _message.value = "Saved."
    }

    fun toggleSfx(on: Boolean) = viewModelScope.launch { settings.setSfxEnabled(on) }
    fun setTheme(mode: ThemeMode) = viewModelScope.launch { settings.setTheme(mode) }
    fun setActionsPerDay(n: Int) = viewModelScope.launch { settings.setActionsPerDay(n) }
    fun setNotify(enabled: Boolean, time: String, ctx: Context) = viewModelScope.launch {
        settings.setNotify(enabled, time)
        // Mirror into SharedPreferences for the BootReceiver / fire-and-rearm
        // path which can't reach DataStore without a coroutine scope.
        ctx.getSharedPreferences("notify_mirror", Context.MODE_PRIVATE).edit()
            .putBoolean("enabled", enabled).putString("time", time).apply()
        if (enabled) MorningReminder.schedule(ctx, time) else MorningReminder.cancel(ctx)
    }
    fun clearMessage() {
        _message.value = null
    }
}
