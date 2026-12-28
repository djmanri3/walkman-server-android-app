package com.djmanri3.Walkman;

import android.webkit.WebView;
import org.json.JSONArray;

/** Las mismas órdenes para el reproductor visible y para Android Auto. */
final class WebCommands {
    private final WebView mWebView;

    WebCommands(WebView view) { mWebView = view; }

    void execute(String command, String arg) {
        // evaluateJavascript comparte el ámbito global con la web. Usar const/let
        // dentro de try para no sobrescribir funciones como t() al buscar o repetir.
        switch (command) {
            case "play":
                mWebView.evaluateJavascript("try { wmAndroidTransport('play'); } catch(e){ console.error('Walkman play:', e.message); }", null);
                break;
            case "pause":
                mWebView.evaluateJavascript("try { wmAndroidTransport('pause'); } catch(e){ console.error('Walkman pause:', e.message); }", null);
                break;
            case "next":
                mWebView.evaluateJavascript("try { nextTrack(); } catch(e){}", null);
                break;
            case "prev":
                mWebView.evaluateJavascript("try { prevTrack(); } catch(e){}", null);
                break;
            case "seek":
                if (arg != null) {
                    final String a = "'" + arg.replace("'", "\\'") + "'";
                    mWebView.evaluateJavascript("try { " +
                            "const d = document.getElementById('audio-player'); if (d && d.duration) {" +
                            "  const seconds = Math.min(Math.max(Number(" + a + ")/1000, 0), d.duration); d.currentTime = seconds; " +
                            "  if (window.AndroidBridge) { try { AndroidBridge.setMediaState(JSON.stringify({" +
                            "    title: document.getElementById('track-title')?document.getElementById('track-title').textContent:''," +
                            "    artist: document.getElementById('track-artist')?document.getElementById('track-artist').textContent:''," +
                            "    album:'', artwork: (document.getElementById('img-current')&&document.getElementById('img-current').src)||''," +
                            "    playing: !d.paused, position: seconds, duration: d.duration })); } catch(e){} }" +
                            "} } catch(e){}", null);
                }
                break;
            case "stop":
                mWebView.evaluateJavascript("try { const d=document.getElementById('audio-player'); if(d){d.pause(); d.currentTime=0;} } catch(e){}", null);
                break;
            case "play_all":
                mWebView.evaluateJavascript("try { if(typeof playlist!=='undefined'&&playlist.length){ playTrack(0); } } catch(e){}", null);
                break;
            case "play_album":
                callPlayContainer(arg, "album");
                break;
            case "play_playlist":
                callPlayContainer(arg, "playlist");
                break;
            case "play_artist":
                callPlayArtist(arg);
                break;
            case "play_track":
                callPlayTrack(arg);
                break;
            case "shuffle":
                mWebView.evaluateJavascript("try { const w=" + ("1".equals(arg) ? "true" : "false")
                        + "; if(typeof isShuffle!=='undefined' && (!!isShuffle)!==w){ toggleShuffle(); } } catch(e){}", null);
                break;
            case "play_shuffle":
                mWebView.evaluateJavascript("try { wmPlayShuffle(); } catch(e){}", null);
                break;
            case "refresh_queue":
                mWebView.evaluateJavascript("try { wmQueueFor(); } catch(e){}", null);
                break;
            case "play_queue":
                if (arg != null) {
                    // Reproduce desde la posición indicada en la cola actual.
                    mWebView.evaluateJavascript("try { const i=Number(" + org.json.JSONObject.quote(arg) + ");" +
                            " if(typeof playlist!=='undefined' && playlist.length && i>=0 && i<playlist.length){ playTrack(i); }" +
                            " try { if(typeof wmQueueFor==='function'){ wmQueueFor(); } }catch(e2){}" +
                            " } catch(e){}", null);
                }
                break;
            case "repeat":
                final int rep;
                try {
                    rep = arg == null ? 0 : Integer.parseInt(arg);
                } catch (NumberFormatException ne) {
                    return;
                }
                mWebView.evaluateJavascript("try { const target=" + rep
                        + "; if(typeof repeatMode!=='undefined'){ let c=0; while(repeatMode!==target && c<3){ toggleRepeat(); c++; } } } catch(e){}", null);
                break;
            case "refresh":
                mWebView.evaluateJavascript("try { window.wmLibraryPush(); } catch(e){}", null);
                break;
            case "reload":
                mWebView.loadUrl(ServerConfig.getUrl(mWebView.getContext()));
                break;
            case "select_library":
                if (arg != null) {
                    JSONArray la = new JSONArray();
                    la.put(arg);
                    mWebView.evaluateJavascript("try { wmSelectLibrary.apply(null," + la.toString() + "); } catch(e){}", null);
                }
                break;
            case "refresh_tracks":
                callRefreshTracks(arg);
                break;
            case "refresh_artist_albums":
                callRefreshArtistAlbums(arg);
                break;
            case "play_search":
                if (arg != null) {
                    JSONArray qa = new JSONArray();
                    qa.put(arg);
                    mWebView.evaluateJavascript("try { wmPlaySearch.apply(null," + qa.toString() + "); } catch(e){}", null);
                }
                break;
            case "search":
                if (arg != null) {
                    JSONArray qa2 = new JSONArray();
                    qa2.put(arg);
                    mWebView.evaluateJavascript("try { wmSearch.apply(null," + qa2.toString() + "); } catch(e){}", null);
                }
                break;
            default:
                break;
        }
    }

    /** Lanza wmPlayContainer(contenedor, tipo) para reproducir un álbum/lista. */
    private void callPlayContainer(String containerId, String kind) {
        if (containerId == null || containerId.isEmpty()) return;
        JSONArray args = new JSONArray();
        args.put(containerId);
        args.put(kind);
        args.put("");
        args.put("");
        mWebView.evaluateJavascript("try { wmPlayContainer.apply(null," + args.toString() + "); } catch(e){}", null);
    }

    /** Lanza wmPlayContainer para una pista concreta: arg = "kind:contenedor:pista". */
    private void callPlayTrack(String arg) {
        if (arg == null) return;
        // arg = "<kind>:<contenedor>:<pista>" (contenedor puede contener ':')
        int last = arg.lastIndexOf(':');
        String trackId = last >= 0 ? arg.substring(last + 1) : "";
        String rest = last >= 0 ? arg.substring(0, last) : arg;
        int fc = rest.indexOf(':');
        String kind = fc > 0 ? rest.substring(0, fc) : "album";
        String containerId = fc > 0 ? rest.substring(fc + 1) : rest;
        JSONArray args = new JSONArray();
        args.put(containerId);
        args.put(kind);
        args.put("");
        args.put(trackId);
        mWebView.evaluateJavascript("try { wmPlayContainer.apply(null," + args.toString() + "); } catch(e){}", null);
    }

    /** Lanza wmTracksFor(contenedor, tipo): arg = "album|id" o "playlist|id". */
    private void callRefreshTracks(String arg) {
        if (arg == null) return;
        int bar = arg.indexOf('|');
        if (bar <= 0) return;
        String kind = arg.substring(0, bar);
        String id = arg.substring(bar + 1);
        JSONArray args = new JSONArray();
        args.put(id);
        args.put(kind);
        mWebView.evaluateJavascript("try { wmTracksFor.apply(null," + args.toString() + "); } catch(e){}", null);
    }

    /** Lanza wmPlayArtist(artista, nombre): arg = "artifactId|artistName". */
    private void callPlayArtist(String arg) {
        if (arg == null) return;
        int bar = arg.indexOf('|');
        String artistId = bar >= 0 ? arg.substring(0, bar) : arg;
        String name = bar >= 0 ? arg.substring(bar + 1) : "";
        JSONArray args = new JSONArray();
        args.put(artistId);
        args.put(name);
        mWebView.evaluateJavascript("try { wmPlayArtist.apply(null," + args.toString() + "); } catch(e){}", null);
    }

    /** Lanza wmArtistAlbums(artista, nombre): arg = "artifactId|artistName". */
    private void callRefreshArtistAlbums(String arg) {
        if (arg == null) return;
        int bar = arg.indexOf('|');
        String artistId = bar >= 0 ? arg.substring(0, bar) : arg;
        String name = bar >= 0 ? arg.substring(bar + 1) : "";
        JSONArray args = new JSONArray();
        args.put(artistId);
        args.put(name);
        mWebView.evaluateJavascript("try { wmArtistAlbums.apply(null," + args.toString() + "); } catch(e){}", null);
    }

}
