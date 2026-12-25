# CinemaFlow para Android

Esta versión de prueba usa el mapa de CinemaFlow y el sitio oficial de Caribbean en una misma sesión de Android WebView. Requiere Android 9 o posterior, una versión actual de Android System WebView y conexión a Internet.

## Uso

1. Elige la película, el cine y el horario. Toca **Elegir en CinemaFlow**, marca tus butacas y pulsa **Continuar como invitado**.
2. La app comprueba la sala y los asientos, abre la función y utiliza la opción oficial de invitado cuando encuentra un carrito vacío. Si tienes una sesión abierta, el cine puede conservarla.
3. Elige el primer boleto en Caribbean. Para usar el mismo tipo de boleta en todas las butacas, marca la casilla antes de añadir el primero. El asistente solo repite la elección si coinciden el nombre y el importe que muestra el cine. Pueden aplicarse cargos de servicio al pagar.
4. Revisa las butacas, los importes y los pasos restantes del carrito. Caribbean controla la reserva, el pago y la emisión de las boletas.

Si ya elegiste en Chrome para Android, abre el mapa de CinemaFlow y toca **Abrir en app Android**. Se envía un borrador al paquete de la app. Revisa la selección antes de continuar. Si el navegador no permite abrir la app, usa la cartelera de la aplicación directamente.

## Límites

- Es una ayuda local de navegación. La app no usa credenciales de integrador ni implementa una API de reservas. Depende de los controles visibles de Caribbean y puede requerir intervención si cambian.
- La selección validada caduca en dos minutos o al empezar la función. La app la usa una sola vez, con la sucursal y la función exactas. La app comprueba que cada etiqueta sea inequívoca y que las butacas anteriores sigan seleccionadas.
- Si hay un conflicto o se detiene el asistente, revisa las boletas que ya aparecen en el carrito. Detener el asistente no cancela acciones que el cine ya haya aceptado.
- El asistente no pulsa pagos, no lee credenciales, tarjetas ni cookies y no traslada sesiones al servidor. La única autorización declarada en Android es Internet.
- La selección manual en la web y el complemento opcional para navegador siguen disponibles.

## Compilar y probar

Se necesitan JDK 17 o 21, Android SDK Platform 36, Build Tools 36.0.0, Bash y zip. Define `ANDROID_HOME` y ejecuta `bash android/build.sh` desde el repositorio. Alternativamente define `ECJ_JAR` para usar Eclipse Compiler for Java. El script prueba el destino y la caducidad y genera un APK de desarrollo firmado en `android/build/`. La clave local de prueba queda fuera del repositorio. Para publicar una versión de tienda se requiere una clave de publicación gestionada por el propietario.

La suite de navegador usa `npm run build` y `npm run test:e2e`. Simula el puerto de mensajes y el carrito. Para validar en un dispositivo, comprueba el acceso de invitado y el cuadro de tarifas sin añadir boletas a una función real. Para probar reservas y pagos se necesita un entorno de pruebas del operador.
