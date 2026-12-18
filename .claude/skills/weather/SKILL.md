---
name: weather
description: Obtiene el tiempo (meteorología) actual y la previsión para una ciudad usando Open-Meteo, sin API key. Úsala cuando el usuario pregunte por el clima, temperatura, lluvia, viento o previsión de un lugar.
---

# Weather

Consulta la meteorología con la API gratuita de Open-Meteo (sin clave).

## Pasos

1. **Ubicación**: usa la ciudad que indique el usuario. Si no da ninguna, usa por defecto **Burjassot** (lat 39.50984, lon -0.41327, Europe/Madrid; puedes saltarte la geocodificación). No envíes datos personales del usuario a la API; solo el nombre de la ciudad.
2. **Geocodificar** (obtén `latitude`, `longitude`, `name`, `country`, `timezone`):

   ```bash
   curl -s "https://geocoding-api.open-meteo.com/v1/search?name=<CIUDAD>&count=1&language=es&format=json"
   ```

   Si `results` no existe, informa que no se encontró la ciudad. Codifica espacios como `%20`.
3. **Obtener el tiempo**:

   ```bash
   curl -s "https://api.open-meteo.com/v1/forecast?latitude=<LAT>&longitude=<LON>&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3"
   ```
4. **Responder** de forma concisa: condiciones actuales (temperatura, sensación térmica, humedad, viento, precipitación) y previsión de 3 días (mín/máx, prob. de lluvia). Traduce `weather_code` con la tabla de abajo. Unidades: °C, km/h, mm.

## Códigos WMO (`weather_code`)

| Código | Significado |
| --- | --- |
| 0 | Despejado |
| 1, 2, 3 | Mayormente despejado / parcialmente nublado / nublado |
| 45, 48 | Niebla |
| 51, 53, 55 | Llovizna |
| 56, 57 | Llovizna helada |
| 61, 63, 65 | Lluvia (débil / moderada / fuerte) |
| 66, 67 | Lluvia helada |
| 71, 73, 75, 77 | Nieve |
| 80, 81, 82 | Chubascos |
| 85, 86 | Chubascos de nieve |
| 95 | Tormenta |
| 96, 99 | Tormenta con granizo |

## Notas

- Si `curl` falla (sin red), dilo claramente; no inventes datos.
- Para otras unidades añade `&temperature_unit=fahrenheit` o `&wind_speed_unit=mph`.
