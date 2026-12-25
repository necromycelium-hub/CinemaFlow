# CinemaFlow RD

Cartelera móvil de República Dominicana hecha con Next.js, React y TypeScript. Las películas, horarios y mapas provienen de Caribbean Cinemas. Puedes elegir cine y fecha, guardar películas en el dispositivo y comparar funciones. El selector móvil muestra primero la distribución de la sala y amplía cada fila con botones numerados.

## Compra en Chrome y otros navegadores

Elige una película, un cine y una hora. Pulsa **Elegir asientos y comprar** para abrir la función oficial dentro de CinemaFlow. Entra como invitado o con tu cuenta de Caribbean, marca tus butacas una sola vez en su mapa y elige las tarifas. Esta ruta funciona sin instalar extensiones. Si la vista integrada no carga o el navegador bloquea la sesión, **Abrir web** abre la función en otra pestaña. Puede que tengas que volver a elegir si cambias de pestaña a mitad de la compra.

**Ver mapa de CinemaFlow** permite comparar filas. Si marcas butacas en esa vista y eliges **Comprar con guía de asientos**, el servidor verifica la función y las butacas. Las que sigan disponibles se muestran como referencia sobre el mapa oficial, donde debes marcarlas. Los números no se envían en el enlace.

### App Android de prueba

Desde la [app Android](android/README.md) puedes elegir directamente en el mapa de CinemaFlow. Desde Chrome para Android puedes usar **Abrir en app Android** si ya tienes la aplicación. En la app, revisa la selección y pulsa **Continuar como invitado**. La app abre la función de Caribbean, marca las butacas disponibles y espera tu elección de tarifa. Puedes optar por repetirla si el precio y el tipo de boleto coinciden. Confirma el carrito y el pago en el cine.

### Preselección opcional en el navegador

1. Instala [Tampermonkey para Firefox de Android](https://addons.mozilla.org/es/firefox/addon/tampermonkey/) o [la extensión de escritorio](https://www.tampermonkey.net/).
2. Abre el [script de asientos](https://raw.githubusercontent.com/necromycelium-hub/CinemaFlow/mobile-checkout/public/cinemaflow.user.js) en el mismo navegador. Revisa el código y los dominios, instala y recarga el mapa de CinemaFlow.
3. Comprueba que diga **Preselección activa** y pulsa **Llevar asientos a Caribbean**. Usa la misma pestaña. En Caribbean, inicia sesión o entra como invitado y elige la tarifa de cada butaca. Si cancelas o cambia la sala, revisa la selección manualmente.

El complemento se usa desde **Ver mapa de CinemaFlow** y funciona en los dominios indicados en [su cabecera](public/cinemaflow.user.js). Cada traslado se usa una vez y vence a los dos minutos o al comenzar la función.

El mapa refleja una consulta puntual. Caribbean controla el carrito, las tarifas, cualquier retención, el pago y la emisión de las boletas. La preselección depende de la interfaz del cine y puede dejar de funcionar si cambia esa interfaz.

## Desarrollo

Usa Node.js 22 o posterior.

```sh
npm install
npm run dev
```

La aplicación abre en [localhost](http://localhost:3000). Para verificar los cambios ejecuta los siguientes comandos.

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

La prueba de navegador usa una compilación de producción local, funciones y salas simuladas y una implementación de prueba del almacenamiento por pestaña. Se puede indicar la ruta de un navegador instalado mediante `CHROMIUM_PATH`. Las pruebas de compra no envían pedidos al cine. Ver [contratos de la API](docs/API.md).
