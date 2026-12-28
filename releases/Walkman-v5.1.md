## Walkman 5.1 para Android

Descarga **Walkman-v5.1.apk** e instálalo sobre la versión anterior. Conserva el mismo certificado y el mismo identificador de aplicación. La release 4.2 figuraba en Android como 5.0. Esta actualización aparece como 5.1 (código 6).

### Cambios desde la 4.2

**Reproducción al cambiar de red**

- Android avisa al reproductor cuando cambia la red predeterminada o se recupera el acceso a Internet. Si la música sigue sonando con el audio almacenado en el búfer, la app deja que continúe.
- Si la pista se interrumpe o se queda bloqueada durante el cambio, Walkman intenta recuperarla desde la última posición conocida sin recargar la página ni reconstruir la cola. Funciona con el reproductor web y el adaptador Sony.
- Se realizan hasta tres reintentos con esperas progresivas. Pausar o cambiar de pista cancela la recuperación anterior. Las lecturas del servidor también se reintentan ante fallos transitorios, sin repetir envíos ni cambios de datos.

**Android Auto y controles multimedia**

- Se ha corregido la detección del servicio por Android Auto y la recuperación de la sesión multimedia al recrear el servicio.
- La sesión anuncia que admite reproducir por identificador y deja de avanzar el contador de tiempo en pausa.

**Personalización y temas**

- Nuevo selector de color del icono de inicio en los ajustes de la app. La elección se conserva al volver a abrir Walkman.
- El visualizador se ajusta al espacio disponible al cambiar de tema o salir de pantalla completa.
- Barras de estado transparentes en Ericsony, WalkmanHiRes y PS3-XMB. Media Go también aprovecha las barras de estado y navegación transparentes.

**PS3-XMB**

- El botón y el gesto Atrás de Android cierran primero las opciones y permiten volver desde ajustes, álbumes, artistas y listas hasta las categorías.
- Nuevos controles táctiles opcionales con cruceta a la izquierda y botones a la derecha. La X confirma la selección y se evitan pulsaciones accidentales sobre el fondo al abrir una canción.

**Pruebas y herramientas**

- Se han añadido pruebas de recuperación de red, iconos y controles PS3-XMB, y se han ampliado las de navegación, temas y márgenes del visualizador. El repositorio incluye un generador de iconos por color.

[Todos los cambios desde la 4.2](https://github.com/djmanri3/walkman-server-android-app/compare/4.2...5.1)
