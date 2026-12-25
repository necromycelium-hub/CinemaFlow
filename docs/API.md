# CinemaFlow API

## Catálogo

- `GET /api/cinemas` entrega el directorio dominicano.
- `GET /api/movies?date=YYYY-MM-DD` agrupa las funciones futuras de esa fecha. Sin fecha usa la hora local de República Dominicana.
- `GET /api/movies?include=showtimes` incluye las sucursales y los horarios publicados para que la aplicación pueda filtrar sin una nueva petición. El campo `missing` identifica las sucursales que no respondieron. Una cartelera sin horarios no se sustituye por datos de prueba.
- `GET /api/screenings?cinemaId=sambil&date=YYYY-MM-DD` entrega la cartelera de una sucursal.
- `GET /api/health` informa del estado del servicio. CinemaFlow no vende ni emite entradas.

Los documentos públicos se pueden reutilizar durante 15 minutos. La opción `refresh=1` solicita una nueva lectura. Se filtran las funciones que ya comenzaron en la zona horaria de Santo Domingo.

## Validación de asientos

`GET /api/seats?bookingUrl=...` admite los enlaces HTTPS de una función o sala del sitio dominicano. Se comprueban la sucursal registrada y el horario publicado. La consulta pide el plano de la sala sin crear órdenes. El parámetro `summary=1` devuelve solo el estado, la sala y las cantidades. Las respuestas de asientos usan `private, no-store`.

`POST /api/seats/handoff` recibe el enlace oficial, el identificador de sala y un arreglo de entre una y diez parejas únicas de identificador y etiqueta. Un identificador interno puede ser distinto del número impreso en el mapa. Envía ambos exactamente como aparecen en la consulta de asientos.

```json
{
  "bookingUrl": "https://rd.caribbeancinemas.com/sambil/checkout/seats/301/",
  "chartId": "7",
  "seats": [{ "id": "A3", "label": "A1" }]
}
```

Los valores anteriores son de prueba. La respuesta 200 valida la disponibilidad y entrega la ruta oficial, la función, las etiquetas y el vencimiento. `selectionTransferred` permanece en `false` porque el servidor solo valida. Una solicitud inválida devuelve 400. Un cambio de sala o asiento devuelve 409 con el plano actualizado y la selección que sigue válida. Una función retirada o iniciada devuelve 410. Un plano ausente devuelve 404 y un fallo de la fuente devuelve 502.

## Continuidad en el navegador

Con el complemento, un clic explícito en CinemaFlow habilita el envío durante la validación. El complemento guarda temporalmente en la pestaña la ruta exacta de la sala, los números de asiento y el vencimiento. Los consume una sola vez en el sitio oficial. Detecta si el mapa amplió la vista en el primer toque, verifica el marcador visual y espera a que el cliente resuelva cada diálogo.

Una butaca marcada no demuestra que exista una reserva. El complemento se detiene en caso de discrepancia, selección incompatible, caducidad, cambio de función o cancelación. No copia cookies, intercepta peticiones, elige tarifas, opera sobre campos de cuenta o pago ni pulsa botones de compra. Las pruebas de integración usan datos simulados y no crean órdenes.
