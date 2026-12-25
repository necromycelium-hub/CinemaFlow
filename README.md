# CinemaFlow RD

Cartelera móvil de República Dominicana hecha con Next.js, React y TypeScript. Las películas, horarios y mapas provienen de Caribbean Cinemas. Puedes elegir cine y fecha, guardar películas en el dispositivo y comparar funciones. El selector móvil muestra primero la distribución de la sala y amplía cada fila con botones numerados.

## Compra

Elige película, cine y hora. Para comprar directamente puedes abrir la función en Caribbean. Si prefieres planificar en CinemaFlow, abre la sala, toca una fila y elige hasta diez asientos. El servidor vuelve a verificar la función y las butacas antes de salir. Si algo cambia, se conserva la parte válida de la selección para que la revises.

### Preselección opcional

1. Instala [Tampermonkey para Firefox de Android](https://addons.mozilla.org/es/firefox/addon/tampermonkey/) o [la extensión de escritorio](https://www.tampermonkey.net/).
2. Abre el [script de asientos](https://raw.githubusercontent.com/necromycelium-hub/CinemaFlow/mobile-checkout/public/cinemaflow.user.js) en el mismo navegador. Revisa el código y los dominios, instala y recarga el mapa de CinemaFlow.
3. Comprueba que diga **Preselección activa** y pulsa **Llevar asientos a Caribbean**. Usa la misma pestaña. En Caribbean, inicia sesión o entra como invitado y elige la tarifa de cada butaca. Si cancelas o cambia la sala, revisa la selección manualmente.

El complemento funciona en los dominios indicados en [su cabecera](public/cinemaflow.user.js). Cada traslado se usa una vez y vence a los dos minutos o al comenzar la función. Sin el complemento, la web permite copiar la selección y abrir exactamente esa sala para marcar los asientos a mano.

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
