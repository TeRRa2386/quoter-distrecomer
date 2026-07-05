# Cotizador Mancha

Aplicacion Android para crear cotizaciones desde el celular, generar PDF, guardar el historial local y reenviar cotizaciones por WhatsApp o correo.

## Objetivo

Esta app reemplaza el flujo manual del bot de WhatsApp con una experiencia directa para celular. La idea es que Luz Angela pueda:

- Crear una cotizacion paso a paso.
- Capturar los mismos datos que pregunta el bot actual.
- Generar un PDF de la cotizacion.
- Guardar los PDF en el celular.
- Consultar cotizaciones anteriores desde la app.
- Compartir el PDF por WhatsApp, Outlook/Hotmail u otras apps disponibles en Android.

## Datos de la cotizacion

La app debe pedir:

- Tipo de precio: publico o distribuidor.
- Porcentaje de utilidad para precio distribuidor.
- Nombre del cliente.
- Tiempo de entrega en dias habiles.
- Valor de instalacion opcional.
- Productos con ubicacion, referencia, precio y unidades.
- Descuento opcional.

## Calculos

La app calcula:

- Subtotal de productos.
- Descuento, si aplica.
- IVA del 19%.
- Valor de instalacion, si aplica.
- Total final.

## Tecnologias

Proyecto creado con Expo y React Native.

Dependencias principales:

- `expo-print`: generar PDF.
- `expo-file-system`: guardar archivos en el celular.
- `expo-sharing`: compartir PDF con WhatsApp, correo y otras apps.
- `@react-native-async-storage/async-storage`: guardar historial local.

## Comandos

Instalar dependencias:

```bash
npm install
```

Iniciar Expo:

```bash
npm start
```

Iniciar la app instalada como development build:

```bash
npm run dev-client
```

Abrir en Android:

```bash
npm run android
```

Crear ejecutable Android de desarrollo:

```bash
npx eas login
npx eas init
npx eas-cli build -p android --profile development
```

Probar la app instalada como development build:

```bash
npx expo start --dev-client --tunnel -c
```

Crear APK Android instalable sin depender del servidor de desarrollo:

```bash
npm run build:android:apk
```

El paquete correcto para EAS es `eas-cli`. Por eso, si no tienes `eas` instalado globalmente, usa `npx eas-cli ...`.

## Estado actual

El proyecto ya fue creado en una carpeta independiente:

```text
D:\Developing\cotizador-mancha
```

No modifica el proyecto del bot:

```text
D:\Developing\bot-whatsapp
```

## Proximo paso

Construir la primera version funcional de la app en `App.js`:

- Pantalla de nueva cotizacion.
- Pantalla de historial.
- Generacion de PDF.
- Guardado local.
- Compartir PDF desde la cotizacion o desde el historial.
