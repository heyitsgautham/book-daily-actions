package com.dailypage.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

@CapacitorPlugin(
    name = "ContinuousSpeech",
    permissions = {
        @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mic")
    }
)
public class ContinuousSpeechPlugin extends Plugin {
    private static final String TAG = "ContinuousSpeech";

    private SpeechRecognizer recognizer;
    private boolean usingOnDevice = false;
    private volatile boolean active = false;
    private boolean restartScheduled = false;
    private final Handler main = new Handler(Looper.getMainLooper());
    private AudioManager audioManager;
    private int prevMusicVol = -1;
    private boolean muted = false;
    private String committed = "";

    @PluginMethod
    public void available(PluginCall call) {
        boolean avail = SpeechRecognizer.isRecognitionAvailable(getContext());
        JSObject ret = new JSObject();
        ret.put("available", avail);
        ret.put("onDevice", canUseOnDevice());
        call.resolve(ret);
    }

    private boolean canUseOnDevice() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return false;
        try { return SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext()); }
        catch (Throwable t) { return false; }
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (active) { call.resolve(); return; }
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("mic", call, "afterPerm");
            return;
        }
        beginActive(call);
    }

    @PermissionCallback
    private void afterPerm(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            call.reject("RECORD_AUDIO denied");
            return;
        }
        beginActive(call);
    }

    private void beginActive(PluginCall call) {
        committed = "";
        active = true;
        main.post(this::startSegment);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        active = false;
        main.post(() -> {
            if (recognizer != null) {
                try { recognizer.stopListening(); } catch (Exception e) {}
            }
            unmuteAudio();
            JSObject ret = new JSObject();
            ret.put("transcript", committed);
            notifyListeners("end", ret);
        });
        call.resolve();
    }

    private void muteAudio() {
        if (muted || canUseOnDevice()) return; // on-device path doesn't beep
        if (audioManager == null) {
            audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        }
        try {
            prevMusicVol = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0);
            muted = true;
        } catch (Exception e) { Log.w(TAG, "mute failed: " + e.getMessage()); }
    }

    private void unmuteAudio() {
        if (!muted || audioManager == null) return;
        try {
            if (prevMusicVol >= 0) audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, prevMusicVol, 0);
        } catch (Exception e) {}
        muted = false;
    }

    private void startSegment() {
        if (!active) return;
        if (recognizer == null) buildRecognizer();
        if (recognizer == null) {
            JSObject err = new JSObject(); err.put("error", "unavailable");
            notifyListeners("error", err);
            active = false;
            return;
        }
        muteAudio();
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 60000);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 60000);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 30000);
        if (usingOnDevice) {
            i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        }
        try {
            recognizer.startListening(i);
        } catch (Exception e) {
            JSObject err = new JSObject(); err.put("error", String.valueOf(e.getMessage()));
            notifyListeners("error", err);
        }
    }

    private void buildRecognizer() {
        try {
            if (canUseOnDevice()) {
                recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                usingOnDevice = true;
                Log.i(TAG, "Using on-device recognizer (no beep, offline)");
            } else {
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                usingOnDevice = false;
                Log.i(TAG, "Using network recognizer (muting beep)");
            }
            recognizer.setRecognitionListener(listener);
        } catch (Exception e) {
            Log.e(TAG, "buildRecognizer failed: " + e.getMessage());
            recognizer = null;
        }
    }

    private void restartSoon() {
        if (restartScheduled) return;
        restartScheduled = true;
        main.postDelayed(() -> {
            restartScheduled = false;
            if (active) startSegment();
        }, 60);
    }

    private final RecognitionListener listener = new RecognitionListener() {
        @Override public void onReadyForSpeech(Bundle params) {
            main.postDelayed(ContinuousSpeechPlugin.this::unmuteAudio, 120);
            JSObject ret = new JSObject(); ret.put("status", "ready");
            notifyListeners("listeningState", ret);
        }
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float v) {}
        @Override public void onBufferReceived(byte[] b) {}
        @Override public void onEndOfSpeech() {}

        @Override public void onError(int err) {
            // ERROR_NO_MATCH / ERROR_SPEECH_TIMEOUT / ERROR_CLIENT: just restart if active
            if (active) {
                if (err == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                    JSObject ret = new JSObject(); ret.put("error", "not-allowed");
                    notifyListeners("error", ret);
                    active = false;
                    unmuteAudio();
                    return;
                }
                if (err == SpeechRecognizer.ERROR_NETWORK || err == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) {
                    JSObject ret = new JSObject(); ret.put("error", "network");
                    notifyListeners("error", ret);
                    active = false;
                    unmuteAudio();
                    return;
                }
                restartSoon();
                return;
            }
            unmuteAudio();
        }

        @Override public void onResults(Bundle results) {
            ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (matches != null && !matches.isEmpty()) {
                String text = matches.get(0);
                if (text != null && !text.isEmpty()) {
                    committed = (committed.isEmpty() ? text : (committed + " " + text)).trim();
                    JSObject ret = new JSObject();
                    ret.put("segment", text);
                    ret.put("committed", committed);
                    notifyListeners("segment", ret);
                }
            }
            if (active) restartSoon();
            else unmuteAudio();
        }

        @Override public void onPartialResults(Bundle partial) {
            ArrayList<String> matches = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (matches != null && !matches.isEmpty()) {
                String text = matches.get(0);
                if (text != null && !text.isEmpty()) {
                    String joined = committed.isEmpty() ? text : (committed + " " + text);
                    JSObject ret = new JSObject();
                    ret.put("partial", text);
                    ret.put("joined", joined.trim());
                    notifyListeners("partial", ret);
                }
            }
        }

        @Override public void onEvent(int eventType, Bundle params) {}
    };

    @Override
    protected void handleOnDestroy() {
        active = false;
        main.post(() -> {
            try { if (recognizer != null) recognizer.destroy(); } catch (Exception e) {}
            recognizer = null;
            unmuteAudio();
        });
        super.handleOnDestroy();
    }
}
