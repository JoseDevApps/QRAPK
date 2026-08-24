# QRPass

App de control de acceso: carga una lista de invitados desde Excel o CSV, escanea
los códigos QR de los pases en la puerta y exporta el reporte del evento.

Funciona sin conexión: la lista y el historial de escaneos se guardan en el
dispositivo, así que se puede cerrar la app y continuar más tarde.

## Requisitos de la plataforma

| | |
|---|---|
| Expo SDK | 54 (React Native 0.81, React 19) |
| Android `compileSdk` / `targetSdk` | **36 (Android 16)** |
| Android `minSdk` | 24 (Android 7.0) |
| Arquitectura | New Architecture (Fabric + TurboModules) |

Los niveles de API se declaran en `app.json`, en el plugin `expo-build-properties`.
Al ejecutar `npx expo prebuild` se propagan a `android/gradle.properties`, de donde
los toma `android/app/build.gradle`.

## Desarrollo

```bash
npm install
npm run android      # compila e instala en un dispositivo o emulador
npm start            # solo el servidor de Metro
```

Comprobaciones:

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm test             # jest
npm run doctor       # expo-doctor
```

Tras cambiar la configuración nativa en `app.json`, regenera la carpeta `android/`:

```bash
npm run prebuild
```

## Compilar el APK

Con EAS (recomendado, gestiona la firma):

```bash
npx eas build -p android --profile preview          # APK interno
npx eas build -p android --profile production       # AAB para Play Store
npx eas build -p android --profile production-apk   # APK firmado de release
```

En local, con el Android SDK instalado:

```bash
cd android && ./gradlew assembleRelease
```

> El perfil de release de Gradle usa el `debug.keystore` de la plantilla de Expo.
> Sirve para pruebas, pero un APK distribuible debe firmarse con tu propio
> keystore; EAS lo hace por ti en los perfiles de arriba.

## Formato del archivo de invitados

`.xlsx`, `.xls` o `.csv`, una fila por invitado. Se lee la primera hoja.

| Columna | Obligatoria | Descripción |
|---|---|---|
| `code` | Sí | El código impreso en el pase. Se compara sin espacios sobrantes. |
| `status` | Sí | `available` para un pase sin usar. La app lo cambia a `scanned`. |
| `id` | No | Identificador legible que se muestra al escanear. |

Los nombres de columna no distinguen mayúsculas: `Code`, `CODE` y `code` valen igual.
Cualquier otra columna se conserva y reaparece en el reporte exportado.

> **Cambio en 3.0.** Antes las columnas se llamaban `QRCode`, `Status` y `QR ID`. Los
> archivos con los nombres antiguos ya no se cargan, pero una lista que quedó guardada
> en el teléfono con una versión anterior se convierte sola al abrir la app, así que un
> evento a medias no pierde los ingresos ya registrados.

Al escanear, cada pase cae en uno de tres resultados:

- **APPROVED** — está en la lista y no se había usado; queda marcado como `scanned`.
- **ALREADY USED** — ya se había escaneado; se registra en la lista de duplicados
  junto con la hora del primer escaneo.
- **DENIED** — el código no está en la lista.

## Estructura

```
app/                  Rutas de expo-router
  (tabs)/index.tsx      Load   – elegir y validar el archivo
  (tabs)/scan.tsx       Scan   – cámara y resultado del escaneo
  (tabs)/report.tsx     Report – resumen, duplicados y exportación
components/ui/        Botón, barra de progreso e iconos compartidos
constants/Theme.ts    Colores, espaciados y tipografía
lib/guest.ts          Modelo de datos y reglas puras (índice, stats, migración)
lib/guestList.ts      Lectura y validación de la hoja de cálculo
contexts/             Estado compartido y persistencia
__tests__/            Pruebas del parseo, el escaneo y la persistencia
```

Las reglas viven en `lib/`, sin React ni módulos nativos, para poder probarlas como
funciones normales. `contexts/FileDataContext.tsx` solo sostiene el estado y lo guarda.
