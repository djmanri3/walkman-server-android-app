## Walkman 5.2 for Android

You can now browse albums and playlists and start playback from Android Auto without opening Walkman on your phone first.

**Installation** — Download [Walkman-v5.2.apk](https://github.com/djmanri3/walkman-server-android-app/releases/download/5.2/Walkman-v5.2.apk) and install it over your existing copy to keep your settings. This build uses the same application ID and signing certificate as the previous release. Android reports version 5.2 (version code 8). The earlier 4.2 release appeared as 5.0 on Android.

### New in 5.2 and 5.1.1

- **Android Auto startup.** The media service now starts a background player on demand. It queues requests while the library connects, so opening an album or playlist can load tracks that have never been cached on the phone.
- **Playback on the phone.** Opening Walkman while Android Auto is playing reuses the same player and queue. Browsing alone does not request playback.
- **Automatic track advance.** Fixed a bug that could leave the previous song loaded after seeking or changing repeat mode. Android Auto commands now keep their variables separate from the web player's translation and interface functions.
- **Privacy.** Removed debug logging of the full media state, which could include artwork URLs.
- **Testing.** Added regression tests for Android Auto commands, silent browsing, playback requests and the handoff to the phone screen.

### Also included since 4.2

#### Network recovery

- Walkman detects changes between Wi-Fi and mobile data. Buffered audio keeps playing while Android checks the new connection.
- If playback stalls or fails during the switch, Walkman tries to resume from the last known position without reloading the page or rebuilding the queue. This works with both the web player and the Sony audio adapter.
- Recovery makes up to three attempts with increasing delays. Pausing or choosing another track cancels recovery. Temporary server failures can also trigger retries for read-only requests.

#### Android Auto and media controls

- Improved service discovery and media session recovery when Android recreates the service.
- The media session advertises playback by media ID and keeps the progress counter still while paused.

#### Appearance and navigation

- Choose a launcher icon color in settings. Walkman remembers your choice after restarting.
- The visualizer adjusts to the available screen space when switching themes or leaving fullscreen.
- Ericsony, WalkmanHiRes and PS3-XMB use a transparent status bar. Media Go uses transparent status and navigation bars.
- In PS3-XMB, Android Back closes the options panel first, then navigates back through settings, albums, artists and playlists to the category list.
- Optional PS3-XMB touch controls put the directional pad on the left and action buttons on the right. The cross button confirms the selection without triggering an accidental background change.

#### Tools and tests

The repository includes an icon color generator and expanded tests for network recovery, launcher icons, PS3-XMB controls, navigation, themes and visualizer layout.

[Full changelog from 4.2 to 5.2](https://github.com/djmanri3/walkman-server-android-app/compare/4.2...5.2)
