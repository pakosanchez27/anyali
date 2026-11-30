# appbb-ui

Frontend de AppBB (SaaS de cuidado infantil). React + TypeScript + Vite.

## Stack

| Pieza | Versión |
| --- | --- |
| React | 19 |
| TypeScript | 6 (`strict: true`) |
| Vite | 8 |
| Tailwind CSS | 4 (vía `@tailwindcss/vite`) |
| shadcn/ui | estilo `new-york`, base `slate` |
| Iconos | `lucide-react` |

Tailwind 4 no usa `tailwind.config.js`: los tokens viven en `src/index.css` dentro de
`@theme inline` y `:root` / `.dark`.

## Comandos

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # typecheck + build de producción
npm run lint      # eslint
npm run generate:api # regenera tipos desde docs/openapi.yaml
npm run preview   # sirve el build
```

## Estructura

```
src/
├─ components/ui/   # componentes de shadcn/ui
├─ components/      # tema y estados reutilizables
├─ layouts/         # shells público y autenticado
├─ pages/           # pantallas asociadas a rutas
├─ lib/utils.ts     # helper cn()
├─ App.tsx
├─ index.css        # Tailwind + tokens de diseño
└─ main.tsx
```

## Alias de imports

`@/*` apunta a `src/*` (configurado en `tsconfig.json`, `tsconfig.app.json` y
`vite.config.ts`).

```ts
import { Button } from '@/components/ui/button'
```

## Contrato de API y mocks

`docs/openapi.yaml` es el contrato HTTP inicial. Describe autenticación, familias,
perfiles infantiles, lactancia, biberones, lotes de leche extraída, timeline y
sincronización.

No se edita `src/api/types.gen.ts` a mano. Cada cambio del contrato requiere:

```bash
npm run generate:api
npm run typecheck
```

En desarrollo, MSW intercepta `/api/v1/*` y proporciona un backend local. Incluye
una familia, tres perfiles infantiles, sesiones de lactancia, biberones y lotes
de leche extraída para construir pantallas sin que Laravel esté disponible. Para
conectarse al API real, define:

```bash
VITE_ENABLE_MSW=false
VITE_API_BASE_URL=https://tu-api.example/api/v1
```

Los handlers están en `src/mocks/handlers.ts`; los datos de prueba, en
`src/mocks/seed.ts`. El cliente tipado se expone desde `src/api/client.ts`.

### Sesión de demostración

Con MSW habilitado, usa estas credenciales en `/acceder`:

```text
francisco@example.test
Password123!
```

El `AuthProvider` resuelve la sesión antes de renderizar rutas privadas. Un
visitante anónimo que abre `/app` vuelve a `/acceder` y conserva el destino en
`returnTo`. Al cerrar sesión se vacían los datos de IndexedDB locales.

## Familias y permisos

`FamilyProvider` carga las familias del usuario y persiste la familia activa en
`localStorage`. El selector está disponible en el shell privado y en
`/app/familia`. Los datos offline mantienen `familyId` en cada tabla, por lo que
el cambio de familia no mezcla registros ni operaciones pendientes.

`/app/familia` permite editar nombre, país y zona horaria; invitar, cambiar roles
o revocar cuidadores; y limitar el acceso de cuidadores a cada niño. Los roles
son `owner`, `admin` y `caregiver`.

## Offline-first y sincronización

`src/offline/db.ts` define la base IndexedDB (`appbb-offline`) con Dexie. Las
tablas de dominio llevan siempre `familyId`; los datos de distintas familias no
comparten índices de consulta.

- `saveLocally()` escribe el registro y su operación de outbox en **una sola
  transacción**.
- Los IDs y las operaciones usan UUIDv7 generados en el dispositivo.
- `syncFamily()` realiza **push y después pull**, maneja idempotencia, cursores,
  backoff exponencial y una bandeja de conflictos.
- `SyncStatus` inicia la sincronización al recuperar red y cada 30 segundos.

La tarjeta de demostración en `/app` permite guardar un registro local. Activa
el modo sin conexión en las DevTools, guárdalo, recarga y vuelve a conectarte:
el contador de cambios pendientes confirma que el registro sobrevive y se envía
al recuperar la red.

## Rutas actuales

| Ruta | Uso |
| --- | --- |
| `/` o `/diseno` | Guía viva del sistema de diseño y sus estados. |
| `/acceder` | Inicio de sesión. |
| `/registro` | Creación de cuenta y requisitos de contraseña. |
| `/olvido-contrasena` | Solicitud de recuperación. |
| `/restablecer-contrasena` | Nueva contraseña mediante token. |
| `/verificar-correo` | Reenvío de verificación con sesión autenticada. |
| `/app` | Shell privado y dashboard de demostración. |
| `/app/lactancia` | Cronómetro por pecho, registro retroactivo e historial. |
| `/app/biberones` | Biberones de fórmula o leche extraída, extracción, inventario y descarte de lotes. |
| `/app/sueno` | Cronómetro de sueño, registro retroactivo e historial. |
| `/app/crecimiento` | Peso, longitud, perímetro cefálico e historial de evolución. |
| `/app/cronologia` | Registros unificados y filtros por niño, tipo y fecha. |
| `/app/panales` | Registro de pañales y detalles de evacuación. |
| `/app/familia` | Familia activa, cuidadores, roles y permisos por niño. |
| `/app/sesiones` | Sesiones activas y revocación de dispositivos. |

## Añadir componentes de shadcn/ui

```bash
npx shadcn@latest add card input dialog
```

Los componentes generados importan `cn` desde el paquete `cn` (el helper oficial
actual de shadcn); `src/lib/utils.ts` mantiene además el helper clásico con
`clsx` + `tailwind-merge` para código escrito a mano. Ambos devuelven lo mismo.

## Tema claro / oscuro

`ThemeProvider` persiste la elección en el navegador y respeta
`prefers-color-scheme` en la primera visita. El tema se activa con la clase `dark`
en `<html>`; los tokens están definidos para ambos modos en `src/index.css`.
