# Prueba de carátulas en Android

`ArtworkSmokeTest` comprueba imágenes grandes horizontales, verticales y con
proporciones extremas, imágenes pequeñas y archivos inexistentes. Se ejecuta
con el motor gráfico de un dispositivo Android conectado, sin instalar ni
reemplazar la app.

Desde la raíz del repositorio, con `javac`, `d8` y `adb` en el PATH:

```bash
ART_TEST_DIR=$(mktemp -d /tmp/walkman-art-test.XXXXXX)
ANDROID_API_JAR="$ANDROID_HOME/platforms/android-34/android.jar"
mkdir -p "$ART_TEST_DIR/classes" "$ART_TEST_DIR/dex"
javac -source 8 -target 8 -cp "$ANDROID_API_JAR" -d "$ART_TEST_DIR/classes" \
  app/src/main/java/com/djmanri3/Walkman/ArtworkDecoder.java \
  app/src/main/java/com/djmanri3/Walkman/AlbumArtColor.java \
  tools/tests/ArtworkSmokeTest.java
d8 --lib "$ANDROID_API_JAR" --output "$ART_TEST_DIR/dex" \
  "$ART_TEST_DIR"/classes/com/djmanri3/Walkman/*.class
adb push "$ART_TEST_DIR/dex/classes.dex" /data/local/tmp/walkman-art-test.dex
adb shell 'CLASSPATH=/data/local/tmp/walkman-art-test.dex app_process /system/bin com.djmanri3.Walkman.ArtworkSmokeTest'
```

La prueba debe imprimir `PASS`. Para comprobar la app completa:

```bash
./gradlew :app:assembleDebug :app:lintDebug
```

Si `gradle.properties` apunta a un JDK que ya no existe, se puede usar
`-Dorg.gradle.java.home=/ruta/al/jdk17` sin cambiar la configuración del proyecto.

## Navegación Atrás

Con Node.js y Google Chrome instalados:

```bash
node tools/tests/back-navigation.test.js
```

Comprueba en un navegador real el regreso desde el reproductor, los botones de
volver de la biblioteca, el cierre de paneles y submenús, y el regreso desde el menú principal de My Music a Playing. No instala ni abre la app del dispositivo. El gesto nativo y
la interacción con el teclado deben comprobarse también en Android.

## Carga de Android Auto

Pruebas del puente JavaScript con servidores lentos, peticiones repetidas,
listas vacías, errores, cambios de biblioteca y restauración tardía de la conexión:

```bash
node tools/tests/android-auto-loading.test.js
```

Para probar los resultados asíncronos del servicio y la persistencia en un
dispositivo Android conectado, sin instalar la app, compilar primero el APK y
usar JDK 17, `adb` y `ANDROID_HOME` configurados:

```bash
bash tools/tests/run-android-auto-smoke-test.sh \
  app/build/outputs/apk/debug/app-debug.apk \
  app/build/intermediates/compile_app_classes_jar/debug/bundleDebugClassesToCompileJar/classes.jar \
  /ruta/a/la/cache/gradle/media-1.7.0-api.jar
```

El tercer argumento es el JAR de AndroidX Media generado en la caché de Gradle.
La prueba verifica migración de cachés vacías antiguas, peticiones compartidas, categorías vacías, una biblioteca de
5.000 álbumes, el límite de navegación de 500 elementos, persistencia completa,
espera limitada y respuestas tardías. Debe imprimir `PASS`; tarda unos 14 s.
La prueba no sustituye una comprobación en la pantalla real de Android Auto.

## Reproducción desde Android Auto

```bash
node tools/tests/android-playback.test.js
```

Requiere Google Chrome. Reproduce el fallo del elemento `track-title-text`
ausente tras restaurar la cola, verifica su reparación antes de cambiar de
canción y comprueba que Reproducir y Pausar sean órdenes idempotentes. También
comprueba el inicio de una cola restaurada sin `audio.src`, la reanudación y
las colas vacías. La reproducción real se verifica adicionalmente en Android.

## Importación de música local

```bash
node tools/tests/local-import.test.js
mkdir -p /tmp/walkman-metadata-tests
javac -cp "$ANDROID_HOME/platforms/android-34/android.jar" \
  -d /tmp/walkman-metadata-tests \
  app/src/main/java/com/djmanri3/Walkman/EmbeddedCover.java \
  app/src/main/java/com/djmanri3/Walkman/LocalAudioQuality.java \
  tools/tests/EmbeddedCoverFlacTest.java
timeout 10 java -cp "/tmp/walkman-metadata-tests:$ANDROID_HOME/platforms/android-34/android.jar" \
  com.djmanri3.Walkman.EmbeddedCoverFlacTest
```

Comprueba la finalización de la carga al importar, cancelar, seleccionar una
carpeta vacía o fallar el lector o la web. La prueba FLAC verifica metadatos y
portada, archivos truncados, ausencia de marca de último bloque y bloques de
imagen grandes. El límite de tiempo detecta el antiguo bucle infinito al leer
los bloques FLAC desalineados. Requiere JDK 17 y el SDK de Android.
También comprueba códec, frecuencia de muestreo, profundidad de bits y canales
del STREAMINFO de FLAC (44,1/48/96/192 kHz, 16/24/32 bits).

## Selección de DAC USB

```bash
python3 tools/tests/run-usb-routing-tests.py
```

Ejecuta la clase de selección de salida con dispositivos y callbacks Android
simulados. Comprueba DAC conectado antes de reproducir, conexión durante la
reproducción, varios DAC, exclusión de entradas USB, desconexión, rechazo de
una ruta y limpieza de callbacks al liberar la pista. Requiere JDK 17; no usa
ADB ni verifica el driver, la salida física o el aviso de desconexión del
sistema. Esas comprobaciones requieren un DAC conectado al móvil.

## Restauración de la biblioteca local

`node tools/tests/local-import.test.js` también comprueba que la cola local
recibe las URLs renovadas y conserva los metadatos de calidad, que se retiran
referencias locales ausentes del índice y que no se sustituye un servidor remoto.

Para verificar la persistencia en dispositivo: seleccionar una carpeta una vez,
comprobar `files/local-library/index.json` en los datos privados, cerrar el
proceso con `adb shell am force-stop com.djmanri3.Walkman` y volver a abrir la
app. Deben reaparecer canciones, listas y portadas sin abrir el selector; las
URLs deben usar el nuevo puerto local y permitir reproducir la música. El
índice conserva sus identificadores y su fecha de modificación durante esta
restauración. Volver a seleccionar la carpeta actualiza el índice.

## Temas y pulsación prolongada

```bash
node tools/tests/web-interactions.test.js
```

Requiere Google Chrome. Comprueba el aviso del tema seleccionado a Android,
la apertura del menú existente en filas y tarjetas Music, la supresión del clic
tras mantener pulsado y la conservación del toque corto y el asa de arrastre.
También verifica cancelación al desplazar, recibir varios dedos, retirar una
fila o cancelar el gesto. Ejecuta los casos con Pointer Events y con la
alternativa Touch Events. El velo nativo de la barra de estado se comprueba
en Android: visible en Modern (barra Walkman), Classic y Z1; oculto en
Music, Ericsony, WalkmanHiRes y PS3 · XMB (`ps3`), con barra completamente
transparente. La prueba comprueba también que la cabecera web PS3 no
añada fondo, sombra ni desenfoque bajo los iconos y que los demás temas
conserven su fondo. Se admite también el identificador `ps3-xmb`.
El tema PS3 también se incluye en `node tools/tests/safe-area.test.js` para comprobar los márgenes
al cambiar de tema y entrar o salir de pantalla completa.

## Bibliotecas con muchas portadas

`LargeArtworkSmokeTest` escribe y vuelve a registrar 100 portadas de 3 MB
(300 MB en total) con un heap limitado a 64 MB. Detecta la retención de
imágenes completas en el servidor. Usa una carpeta temporal aislada y la borra
al terminar. Compilar `MiniHttpServer.java` y `LargeArtworkSmokeTest.java` con
`android.jar`, convertir las clases con `d8` y enviar el DEX al dispositivo:

```bash
adb push /ruta/al/classes.dex /data/local/tmp/walkman-large-art.dex
adb shell dalvikvm -Xmx64m -cp /data/local/tmp/walkman-large-art.dex com.djmanri3.Walkman.LargeArtworkSmokeTest disk-only
```

Debe imprimir `PASS`. Para verificar el flujo completo, importar una carpeta
con muchas portadas incrustadas, comprobar que termina, reiniciar la app y
comprobar la restauración y el acceso HTTP a sus portadas.
