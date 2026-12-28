package com.djmanri3.Walkman;

import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Handler;

import java.util.Objects;

/** Sigue la red predeterminada incluso con la actividad en segundo plano. */
final class NetworkMonitor extends ConnectivityManager.NetworkCallback {
    private final ConnectivityManager manager;
    private final Handler main;
    private final Runnable changed;
    private Network network;
    private boolean validated;
    private boolean closed;

    NetworkMonitor(ConnectivityManager manager, Handler main, Runnable changed) {
        this.manager = manager;
        this.main = main;
        this.changed = changed;
        manager.registerDefaultNetworkCallback(this);
        refresh();
    }

    boolean isValidated() { return validated; }

    @Override public void onAvailable(Network network) { main.post(this::refresh); }
    @Override public void onLost(Network network) { main.post(this::refresh); }
    @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
        main.post(this::refresh);
    }

    private void refresh() {
        if (closed) return;
        // Una pérdida tardía de la red anterior no debe invalidar la nueva.
        Network active = manager.getActiveNetwork();
        NetworkCapabilities caps = active == null ? null : manager.getNetworkCapabilities(active);
        boolean ready = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        if (Objects.equals(active, network) && ready == validated) return;
        network = active;
        validated = ready;
        changed.run();
    }

    void close() {
        closed = true;
        manager.unregisterNetworkCallback(this);
    }
}
