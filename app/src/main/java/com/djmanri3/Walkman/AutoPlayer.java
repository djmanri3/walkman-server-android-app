package com.djmanri3.Walkman;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.MutableContextWrapper;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;

import java.util.ArrayDeque;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Reproductor iniciado por MediaBrowser cuando no hay pantalla de Walkman.
 * Se transfiere completo a la actividad, nunca se ejecutan dos colas a la vez. */
final class AutoPlayer implements MediaService.CommandListener {
    private final Context app;
    private final MutableContextWrapper context;
    private final WebView view;
    private final WebCommands commands;
    final SonyAudioEngine audio;
    final MiniHttpServer server;
    private final NetworkMonitor network;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ArrayDeque<String[]> pending = new ArrayDeque<>();
    private boolean released, ready, loading;
    boolean pageLoaded, localRestored;
    private int generation;
    private long deadline;

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            audio.pause();
            onCommand("pause", null);
        }
    };

    AutoPlayer(Context app) {
        this.app = app;
        context = new MutableContextWrapper(app);
        view = new WebView(context);
        commands = new WebCommands(view);
        audio = new SonyAudioEngine(app);
        server = new MiniHttpServer(app);
        server.start();
        MainActivity.configurePlayer(view);
        // Consultar la biblioteca desde el coche no debe iniciar audio por sí solo.
        view.getSettings().setMediaPlaybackRequiresUserGesture(true);
        view.addJavascriptInterface(new AndroidBridge(app), "AndroidBridge");
        view.addJavascriptInterface(audio, "SonyAudio");
        audio.setListener(json -> {
            if (pageLoaded && !released) run("if(window.wmSonyAudioState)wmSonyAudioState(" + json + ")");
        });
        network = new NetworkMonitor(app.getSystemService(ConnectivityManager.class), main,
                () -> { if (pageLoaded) publishNetwork(); });
        ContextCompat.registerReceiver(app, noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return request.isForMainFrame();
            }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                generation++;
                ready = pageLoaded = localRestored = false;
                loading = true;
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (released || pageLoaded) return;
                int token = generation;
                v.evaluateJavascript("!!document.getElementById('audio-player')", result -> {
                    if (released || token != generation || pageLoaded) return;
                    if ("true".equals(result)) initialize(token);
                    else loading = false;
                });
            }
        });
    }

    private void run(String script) { view.evaluateJavascript(script, null); }

    private void publishNetwork() {
        run("if(window.wmNetworkChanged)wmNetworkChanged(" + network.isValidated() + ")");
    }

    private void initialize(int token) {
        pageLoaded = true;
        for (String asset : new String[]{"sony-audio.js", "android-playback.js",
                "network-recovery.js", "local-import.js", "auto-player.js"}) {
            run(MainActivity.loadScriptAsset(app, asset));
        }
        publishNetwork();
        run(MainActivity.LIBRARY_SCRIPT);
        worker.execute(() -> {
            JSONArray tracks = null;
            try {
                tracks = LocalLibraryCache.restore(app, server);
            } catch (Exception ignored) {
                // Un permiso local revocado no debe bloquear el servidor remoto.
            }
            String restore = tracks == null ? "false" : "wmRestoreAndroidLocalTracks(" + tracks + ")";
            main.post(() -> {
                if (released || token != generation) return;
                view.evaluateJavascript(restore, value -> {
                    if (released || token != generation) return;
                    localRestored = true;
                    checkReady(token);
                });
            });
        });
    }

    private void checkReady(int token) {
        if (released || token != generation || ready) return;
        view.evaluateJavascript("!!(window.wmLibraryReady && wmLibraryReady())", value -> {
            if (released || token != generation) return;
            if ("true".equals(value)) {
                ready = true;
                loading = false;
                drain(this::execute);
            } else if (SystemClock.elapsedRealtime() < deadline) {
                main.postDelayed(() -> checkReady(token), 200);
            } else {
                loading = false;
                pending.clear();
            }
        });
    }

    @Override public void onCommand(String command, String arg) {
        if (ready) {
            execute(command, arg);
            return;
        }
        if ("pause".equals(command) || "stop".equals(command)) {
            pending.removeIf(item -> item[0].startsWith("play") || "next".equals(item[0]) || "prev".equals(item[0]));
        }
        if (pending.size() >= 64) pending.removeFirst();
        pending.addLast(new String[]{command, arg});
        if (!loading) {
            loading = true;
            deadline = SystemClock.elapsedRealtime() + 15000;
            view.loadUrl(ServerConfig.getUrl(app));
        }
    }

    private void execute(String command, String arg) {
        if (command.startsWith("play") || "next".equals(command) || "prev".equals(command)) {
            enablePlayback();
        }
        commands.execute(command, arg);
    }

    private void enablePlayback() {
        view.getSettings().setMediaPlaybackRequiresUserGesture(false);
        run("if(window.wmEnablePlayback)wmEnablePlayback()");
    }

    void drain(MediaService.CommandListener target) {
        while (!pending.isEmpty()) {
            String[] item = pending.removeFirst();
            target.onCommand(item[0], item[1]);
        }
    }

    WebView attach(Activity activity) {
        releaseCallbacks();
        context.setBaseContext(activity);
        enablePlayback();
        run("if(window.wmAttachScreen)wmAttachScreen()");
        return view;
    }

    private void releaseCallbacks() {
        released = true;
        main.removeCallbacksAndMessages(null);
        network.close();
        app.unregisterReceiver(noisy);
        worker.shutdownNow();
    }

    void close() {
        releaseCallbacks();
        audio.release();
        server.stop();
        view.destroy();
    }
}
