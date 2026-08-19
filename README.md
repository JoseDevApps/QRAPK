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
| `QRCode` | Sí | El código impreso en el pase. Se compara sin espacios sobrantes. |
| `Status` | Sí | `available` para un pase sin usar. La app lo cambia a `scanned`. |
| `QR ID` | No | Identificador legible que se muestra al escanear. |

Cualquier otra columna se conserva y reaparece en el reporte exportado.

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
contexts/             Estado de la lista de invitados y lógica de escaneo
__tests__/            Pruebas de la lógica de escaneo y persistencia
```

La decisión de aprobar, denegar o marcar un duplicado vive en `registerScan`
(`contexts/FileDataContext.tsx`), separada de la UI y cubierta por pruebas.
