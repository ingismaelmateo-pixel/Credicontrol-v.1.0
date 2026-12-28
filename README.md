# CrediControl — Sistema Personal de Control de Tarjetas de Crédito

**CrediControl** es una aplicación web progresiva (PWA) multiusuario diseñada para administrar tarjetas de crédito personales, consumos, pagos, ingresos, presupuestos, reservas financieras, conciliación de estados de cuenta, alertas automáticas y reportes financieros, con separación estricta de monedas (**DOP** y **USD**) en unidades menores enteras.

## Módulos principales

- **Autenticación y aislamiento multiusuario (Fase 1)**: Registro, inicio de sesión (correo/contraseña y Google), verificación obligatoria de correo para escrituras en la nube, recuperación de contraseña y rutas protegidas.
- **Tarjetas de crédito (Fase 2)**: Alta y edición (solo últimos 4 dígitos), límites, saldos iniciales auditados, fechas de corte y vencimiento, porcentaje de utilización y disponibilidad por moneda.
- **Consumos, pagos y movimientos (Fase 3)**: Libro mayor inmutable en unidades menores, soporte de cuotas, movimientos pendientes/contabilizados/revertidos, claves idempotentes anti-duplicados y pagos que reducen la deuda sin borrar consumos.
- **Ingresos, presupuestos y reservas (Fase 4)**: Registro de ingresos con auditoría, presupuestos mensuales por categoría con alertas al 80 % y 100 %, y reservas vinculadas a tarjetas con aplicación directa a pagos.
- **Estados de cuenta y ciclos bancarios (Fase 5)**: Clasificación automática de movimientos por ciclo (pendientes, contabilizados, post-corte, reversos), conciliación con el banco, bitácora de auditoría y adjuntos PDF privados en Cloud Storage (hasta 15 MB).
- **Alertas y notificaciones push (Fase 6)**: Centro de alertas, configuración por tipo y horario permitido (`America/Santo_Domingo`), Firebase Cloud Messaging (`public/firebase-messaging-sw.js`) y tareas programadas en Cloud Functions (`functions/src/index.ts`).
- **Dashboard avanzado y reportes (Fase 7)**: 7 gráficos interactivos con Recharts, filtros combinados y exportación a **PDF**, **Excel (.xlsx)** e impresión.
- **PWA, seguridad y respaldo (Fase 8)**: Manifiesto PWA, Service Worker con aviso explícito de actualización, experiencia adaptativa móvil/tablet/escritorio, respaldos completos JSON v2 con restauración validada y configuración de Firebase Hosting (`firebase.json`).

## Requisitos previos

- **Node.js 20+** (y `npm` o `bun`)
- Proyecto de **Firebase** con Authentication, Cloud Firestore, Cloud Storage, Cloud Messaging y (opcionalmente para notificaciones automáticas y despliegue propio) Cloud Functions / Hosting.

## Instalación local

```bash
# 1. Instalar dependencias de la aplicación web
npm install

# 2. Instalar dependencias de Cloud Functions (si se van a compilar/desplegar)
cd functions && npm install && cd ..

# 3. Configurar variables de entorno (ver .env.example)
cp .env.example .env
```

La configuración pública de Firebase se resuelve automáticamente desde `firebase-applet-config.json` o mediante variables `VITE_FIREBASE_*` en `.env`. Para habilitar Web Push (FCM), define `VITE_FIREBASE_VAPID_KEY` con el certificado Web Push del proyecto en la consola de Firebase.

## Comandos principales

```bash
# Servidor de desarrollo (puerto 3000)
npm run dev

# Validación de tipos TypeScript
npm run lint

# Pruebas unitarias de lógica pura y seguridad
npx --yes tsx --test src/utils/*.test.ts

# Validación de reglas de seguridad de Firestore
npx eslint firestore.rules

# Compilación de producción
npm run build

# Compilación de Cloud Functions
cd functions && npm run build
```

## Publicación en Firebase Hosting y servicios

El archivo `firebase.json` incluye las rutas de publicación (`dist/`), encabezados de seguridad (`HSTS`, `CSP`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`), reescrituras SPA, referencia a la base de datos Firestore (`ai-studio-78462b1e-7fd7-47c6-9b34-654d715eb697`), reglas de Storage (`storage.rules`) y pre-compilación de Functions.

Desde tu máquina local con Firebase CLI autenticado (`firebase login`):

```bash
npm run build
firebase deploy --only hosting,firestore,storage,functions
```

> **Documentación detallada**: Consulta [`docs/GUIA_TECNICA_Y_OPERACION.md`](./docs/GUIA_TECNICA_Y_OPERACION.md) para arquitectura técnica, seguridad, matriz de compatibilidad PWA, respaldos y recuperación ante incidencias.
