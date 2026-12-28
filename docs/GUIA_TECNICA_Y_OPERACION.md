# Guía Técnica, Seguridad y Operación — CrediControl

## 1. Arquitectura general

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| Interfaz y enrutamiento | `src/pages/*`, `src/components/*` | Vistas protegidas con React Router v7, Tailwind CSS y Recharts. |
| Estado global | `src/context/AuthContext.tsx`, `src/context/AppContext.tsx` | Sesión Firebase Auth, suscripciones en tiempo real a Firestore, respaldo/restauración JSON v2 y modo demostración aislado en memoria. |
| Servicios Firebase | `src/services/*Service.ts` | Operaciones atómicas (`runTransaction` / `writeBatch`), cargas PDF a Cloud Storage y registro de tokens FCM. |
| Lógica pura y validadores | `src/utils/*.ts` | Cálculos en unidades menores enteras, ciclos bancarios, motor de alertas, exportación PDF/XLSX, detector anti-PAN/CVV/PIN y validación de respaldos. |
| Reglas y backend | `firestore.rules`, `storage.rules`, `functions/src/index.ts` | Aislamiento por `uid`, validación estricta de esquemas y programación horaria en `America/Santo_Domingo`. |

### Separación de monedas y precisión numérica
Todos los importes monetarios en `DOP` y `USD` se calculan y persisten en **unidades menores enteras (centavos)** mediante `toMinorUnits` y `fromMinorUnits` (`src/utils/calculations.ts`), evitando errores de punto flotante y manteniendo totales independientes por divisa.

## 2. Configuración de Firebase

- **Proyecto configurado**: `festive-magnet-56tvw` (`firebase-applet-config.json`).
- **Base de datos Firestore**: `ai-studio-78462b1e-7fd7-47c6-9b34-654d715eb697` con índices compuestos en `firestore.indexes.json`.
- **Authentication**: Proveedores Email/Password y Google Sign-In. Las reglas `isVerifiedOwner(userId)` bloquean cualquier escritura si el correo no está verificado.
- **Cloud Storage**: `storage.rules` restringe lectura al propietario y escritura exclusivamente a PDFs válidos (`application/pdf`, extensión `.pdf`, máximo 15 MB) bajo `users/{uid}/statements/{statementId}/`.
- **Cloud Messaging (FCM)**: `public/firebase-messaging-sw.js` atiende notificaciones push en segundo plano; requiere `VITE_FIREBASE_VAPID_KEY` en `.env` (o entorno de compilación) y permiso concedido en el navegador.

## 3. Política de seguridad y privacidad de datos

1. **Cero almacenamiento de secretos bancarios**: La aplicación solo solicita los **últimos 4 dígitos** de cada tarjeta. Tanto `src/utils/security.ts` (validación Luhn y palabras clave CVV/CVC/PIN/claves) como `firestore.rules` (`isSafeCardLabelText`) rechazan números completos de tarjeta o códigos sensibles en formularios y archivos de respaldo.
2. **Auditabilidad e inmutabilidad**: Movimientos, pagos V2, ajustes de saldo e ingresos mantienen bitácoras `auditLog` de solo creación (`allow update, delete: if false`). Los estados de cuenta conciliados no se pueden eliminar mientras conserven estado `reconciled`.
3. **Exportación Excel segura**: Los reportes `.xlsx` utilizan `write-excel-file` (`^4.1.23`) con escape de celdas y sin dependencias vulnerables conocidas.
4. **Cero datos ficticios en producción**: En compilaciones de producción (`import.meta.env.PROD`), la carga de datos de ejemplo permanece oculta y bloqueada para cuentas reales autentificadas.

## 4. Estrategia PWA y matriz de compatibilidad

- **Service Worker (`vite.config.ts`, `src/main.tsx`)**: Estrategia `registerType: 'prompt'` con limpieza automática de cachés obsoletas (`cleanupOutdatedCaches: true`) y comprobación periódica cada hora o bajo demanda desde **Configuración → Buscar actualizaciones**.
- **Iconos y manifiesto**: `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png` y `favicon.svg`.

| Plataforma / Navegador | Instalación PWA | Notificaciones Push (FCM) | Notas operativas |
|---|---|---|---|
| **Windows / Chrome & Edge** | Nativa desde barra de direcciones (`beforeinstallprompt`) | Soportado | Guía contextual automática si el prompt no aparece. |
| **Android / Chrome & Edge** | Nativa (`Instalar app`) | Soportado | Icono `maskable` adaptado al lanzador. |
| **iPhone / iPad (Safari)** | `Compartir → Agregar a pantalla de inicio` | Soportado en iOS/iPadOS 16.4+ solo tras instalar en pantalla de inicio | Safe areas (`env(safe-area-inset-bottom)`) aplicadas en barra inferior y modales `90dvh`. |
| **Firefox (Android / Escritorio)** | Android menú `⋮ → Instalar`; escritorio pestaña anclada | Soportado en escritorio/Android compatibles | Modal instructivo accesible desde **Configuración**. |

## 5. Respaldo, restauración y recuperación de errores

### Copias de seguridad JSON (v2)
- Desde **Configuración → Descargar respaldo JSON**, CrediControl exporta preferencias, tarjetas, movimientos, pagos, estados de cuenta, presupuestos, ingresos y reservas en formato v2 estructurado (omitiendo `ownerId` y enlaces internos de PDF).
- Desde **Restaurar desde JSON**, el archivo pasa por validación de tamaño (`<= 5 MB`), estructura, rangos numéricos y detección anti-PAN/CVV antes de mostrar una vista previa con los totales a importar.
- La restauración sigue el orden `tarjetas → preferencias/presupuestos/ingresos → movimientos/pagos/estados de cuenta → reservas` para respetar las reglas referenciales `cardExists()` y el requisito de saldo acumulado inicial `0` en creación de reservas. Los documentos cuyo ID ya exista se omiten sin sobrescribir históricos ni conciliaciones.

### Procedimientos de recuperación
- **Pantalla o versión desactualizada tras un despliegue**: Pulsar **Configuración → Buscar actualizaciones** o aceptar el aviso inferior *Actualizar*. Si persiste en el navegador, recargar ignorando caché (`Ctrl+Shift+R`).
- **Error `Missing or insufficient permissions` al escribir**: Verificar en Firebase Authentication que `emailVerified` sea `true` (en cuentas nuevas de correo/contraseña, confirmar el enlace enviado al buzón y recargar la sesión).
- **Fallo de red al registrar un movimiento o pago**: Reintentar sin temor a duplicados; la aplicación asigna claves `idempotencyKey` determinísticas (`tx_*`, `pay_*`, `inc_*`, `rmov_*`).
- **Estados de cuenta con PDF tras una restauración**: Los binarios PDF no se incluyen en el JSON; abrir el estado de cuenta restaurado y volver a adjuntar el PDF desde **Estados de cuenta**.
