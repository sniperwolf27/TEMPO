# Tempo

Tempo es una plataforma de citas para múltiples negocios.

- **Clientes**: buscan un negocio, eligen servicio, profesional y una hora libre, y reservan en línea.
- **Negocios**: gestionan su agenda, equipo, servicios, clientes y estadísticas desde su propio panel.
- **Administrador de la plataforma**: aprueba y modera negocios, y gestiona usuarios, categorías y la configuración general.

La interfaz está en **español**. Cada negocio elige su **moneda** (pesos mexicanos, colombianos, chilenos, argentinos, dominicanos, euros, dólares y más), y los importes se muestran con el formato de esa moneda.

Construida con:

- **Next.js 16** (App Router, Cache Components), **React 19**, **TypeScript** y **Tailwind CSS 4**.
- Componentes basados en Radix.
- **Supabase**: Postgres, Auth, Storage y Row Level Security.
- **Zod** y **React Hook Form**.

---

## Puesta en marcha local

Requisitos: Node 20.9 o superior, y Docker (Docker Desktop en Windows/macOS, que en Windows necesita WSL 2).

```bash
npm install
npm run db:start            # levanta Supabase local (Postgres, Auth, Storage, Mailpit)
npm run db:reset            # aplica supabase/migrations y supabase/seed.sql
cp .env.example .env.local  # y pega los valores de `npx supabase status -o env`
npm run dev                 # http://localhost:3000
```

Para rellenar `.env.local` con las claves locales:

| Salida de `npx supabase status -o env` | Variable en `.env.local` |
| --- | --- |
| `API_URL` | `NEXT_PUBLIC_SUPABASE_URL` |
| `PUBLISHABLE_KEY` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| `SECRET_KEY` | `SUPABASE_SECRET_KEY` |

Guarda `.env.local` en **UTF-8**. Si lo guardas en UTF-16, que es lo que hace `>` en Windows PowerShell 5, la CLI de Supabase no puede leerlo.

`npm run db:reset` devuelve la base de datos a los datos de demostración en cualquier momento. Los datos de demo incluyen:

- 11 negocios en México, España, Colombia, Chile, Perú, República Dominicana, Argentina, Puerto Rico y EE. UU., cada uno con su moneda.
- Unas 8.000 citas repartidas en el tiempo, para que el panel y las estadísticas muestren datos realistas.

### Cuentas de demostración

Todas usan la contraseña `Password123!`. La página de inicio de sesión las muestra si `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true`.

| Rol | Correo | Notas |
| --- | --- | --- |
| Administrador | `admin@tempo.app` | Todo lo que hay en `/admin` |
| Dueño de negocio | `owner@tempo.app` | Tiene *Atelier Barber Co.* (CDMX, MXN) y *Estudio Lumen Fotografía* (Barcelona, EUR); el selector de la barra lateral cambia entre ambos |
| Cliente | `customer@tempo.app` | Tiene citas pasadas y próximas |

También hay un negocio **pendiente de aprobación** (*Meridian Asesores*, ARS) y uno **suspendido** (*Glow Brow Bar*).

### Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run db:start` / `db:stop` | Arranca / detiene Supabase local |
| `npm run db:reset` | Recrea la base de datos desde las migraciones y el seed |
| `npm run db:types` | Regenera `src/lib/supabase/database.types.ts` desde el esquema local |

Puertos locales: API `54321`, Postgres `54322`, Mailpit `54324`. Mailpit recoge los correos de autenticación en http://127.0.0.1:54324.

---

## Variables de entorno

| Variable | Dónde | Para qué |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | pública | URL de la API de Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | pública | Clave publicable (anon). Todo acceso con ella pasa por RLS |
| `SUPABASE_SECRET_KEY` | **solo servidor** | La usan únicamente las acciones del administrador que llaman a la API de Auth, para bloquear el inicio de sesión de usuarios desactivados. Sin ella, la desactivación sigue funcionando a nivel de datos. `/admin/settings` indica si está configurada |
| `NEXT_PUBLIC_SITE_URL` | pública | URL absoluta de la app, para redirecciones de Auth y enlaces de calendario |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` | pública | `true` muestra las cuentas de demo en `/login`. Usa `false` en producción |

Las variables `NEXT_PUBLIC_*` se incrustan **al compilar**: si las cambias, vuelve a desplegar. Nunca subas `.env.local` al repositorio; solo `.env.example` está versionado.

---

## Despliegue en Railway

Railway ejecuta la app de Next.js. La base de datos, la autenticación y el almacenamiento de imágenes los pone **Supabase en la nube**: la app depende de Supabase Auth, Storage y la API REST, así que un Postgres a secas no basta. El repositorio ya incluye `railway.json`, que define la compilación, el arranque y el health check en `/api/health`.

### 1. Crear el proyecto de Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com). Elige la región más cercana a tus usuarios.
2. Desde tu equipo, enlaza el proyecto y aplica las migraciones:
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref <ref-del-proyecto>
   ```
   ```bash
   npx supabase db push
   ```
   Esto crea las tablas, las políticas RLS, las funciones de agenda y los buckets de imágenes. No ejecutes el seed en producción.
3. En **Project Settings → API keys**, copia la **URL**, la **publishable key** y la **secret key**.

### 2. Crear el servicio en Railway

1. En [railway.com](https://railway.com): **New Project → Deploy from GitHub repo** y elige este repositorio (rama `main` cuando se fusione el PR).
2. En **Variables**, añade:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SECRET_KEY=sb_secret_...
   NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=false
   ```
   Añádelas **antes** del primer despliegue, porque las `NEXT_PUBLIC_*` se usan al compilar.
3. En **Settings → Networking → Generate Domain**, crea el dominio público. Después añade `NEXT_PUBLIC_SITE_URL=https://<tu-app>.up.railway.app` (o tu dominio propio) y vuelve a desplegar.

Railway detecta Node (`engines.node >= 20.9`), ejecuta `npm run build` y arranca con `npm run start`. Next.js escucha en el puerto `PORT` que asigna Railway, y el despliegue solo se activa cuando `/api/health` responde.

### 3. Configurar Supabase Auth para tu dominio

En **Authentication → URL Configuration**:

- **Site URL**: `https://<tu-app>.up.railway.app`
- **Redirect URLs**: `https://<tu-app>.up.railway.app/**`

En **Authentication → Emails**:

- Activa la confirmación de correo.
- Configura un **SMTP propio** (Resend, Postmark, SES…). El SMTP integrado de Supabase tiene límites muy bajos.
- Pega las plantillas en español de `supabase/templates/` (confirmación, recuperación, cambio de correo, enlace mágico, invitación) con los asuntos que aparecen en `supabase/config.jsonc`.

### 4. Crear el primer administrador

Regístrate en la app y luego, en el **SQL Editor** de Supabase, ejecuta:

```sql
update public.profiles set role = 'admin' where email = 'tu@correo.com';
```

Desde `/admin/settings` puedes fijar la **zona horaria y la moneda predeterminadas** que se proponen a los negocios nuevos.

> ¿Quieres una instalación de demostración con datos de ejemplo? Puedes cargar `supabase/seed.sql` en un proyecto de pruebas desde el SQL Editor. Crea usuarios con contraseña conocida, así que nunca lo hagas en producción.

---

## Qué incluye

**Público:**

- Inicio y `/businesses` (búsqueda y filtro por categoría).
- Página del negocio `/b/[slug]`: servicios, equipo, horario, ubicación y políticas.
- Página de servicio, flujo de reserva `/b/[slug]/book` y `/for-business`.

**Reserva:** servicio → profesional (o *cualquiera disponible*) → fecha (solo se habilitan los días con disponibilidad real) → hora (horarios en vivo) → datos → confirmación, con descarga `.ics`.

- La disponibilidad se calcula en la **zona horaria del negocio**.
- Tiene en cuenta el horario del negocio, los cierres, el horario y los descansos de cada profesional, las ausencias, las citas existentes, la duración y el margen de cada servicio, la antelación mínima y la ventana de reserva.

**Cliente (`/account`):**

- Citas próximas y pasadas.
- Cancelar o cambiar una cita dentro de los plazos del negocio.
- Notificaciones, perfil y ajustes.

**Negocio (`/dashboard`):**

- Resumen con la agenda de hoy y la lista de configuración inicial.
- Citas con filtros y cambios de estado.
- Calendario por día, semana o mes: arrastra para mover una cita y haz clic en un hueco para reservar.
- Servicios, equipo (horario, descansos y ausencias), clientes con notas privadas, estadísticas, perfil (incluida la **moneda**) y ajustes de horario, cierres y políticas.

**Administración (`/admin`):**

- Cola de aprobación de negocios.
- Moderación: aprobar, suspender o desactivar con motivo, avisando al dueño.
- Usuarios, categorías y estadísticas. Los importes se separan **por moneda**, porque nunca se suman monedas distintas.
- Registro de actividad y configuración general.

---

## Monedas

- Cada negocio tiene su moneda (`businesses.currency`), que se elige al crearlo y se puede cambiar en **Perfil del negocio**. La moneda predeterminada de la plataforma se propone a los negocios nuevos.
- Cada cita guarda el precio **y la moneda** del momento en que se reservó, así que cambiar la moneda no altera el historial.
- Los importes se escriben con el formato propio de cada moneda: `$1,080` (MXN), `$143.000` (CLP), `90 €` (EUR), `RD$5,350` (DOP). El catálogo está en `src/lib/constants.ts`.
- En las estadísticas de la plataforma, los totales se muestran por moneda y se puede elegir la moneda de las gráficas.

---

## Arquitectura

```
src/
  app/            rutas (App Router); los datos dinámicos se muestran dentro de <Suspense>
  actions/        server actions: cada cambio se valida con Zod y vuelve a comprobar los permisos
  components/     ui/ (componentes base), layout/, booking/, dashboard/, admin/, charts/
  hooks/          hooks de cliente (p. ej. carga de datos por clave)
  lib/
    format.ts     fechas en español (date-fns/locale es) e importes por moneda
    supabase/     clientes de servidor, navegador, público (cacheable) y admin, y tipos generados
    queries/      lecturas de solo servidor (catálogo, cuenta, negocio, admin)
    validation/   esquemas Zod compartidos, con mensajes en español
  proxy.ts        renueva la sesión de Supabase y protege /account, /dashboard y /admin
supabase/
  migrations/     esquema, RLS y seguridad, motor de agenda, vistas de cliente, admin y auditoría
  templates/      correos de autenticación en español
  seed.sql        datos de demostración
railway.json      compilación, arranque y health check para Railway
```

- **Renderizado y caché:** el catálogo público se sirve con `"use cache"` y etiquetas. Cada cambio llama a `updateTag(...)`, así que se ve al instante.
- **El motor de agenda vive en Postgres:** el cálculo de horarios, las reservas, los cambios, las cancelaciones y los cambios de estado son funciones `SECURITY DEFINER`. Cada una valida permisos, políticas y disponibilidad en una sola transacción.
- **Es imposible reservar dos veces el mismo hueco:** una restricción de exclusión (`btree_gist`) sobre `(employee_id, tstzrange(starts_at, blocked_until))` rechaza cualquier solapamiento entre citas pendientes y confirmadas, incluso entre reservas simultáneas.

## Seguridad

- **Autenticación:** Supabase Auth (correo y contraseña, recuperación de contraseña), con la sesión en cookies HTTP-only que renueva `src/proxy.ts`.
- **Autorización en la base de datos:** RLS en todas las tablas.
  - Cada cliente ve solo sus citas.
  - Cada negocio ve y modifica solo sus propios datos.
  - El público solo ve negocios activos.
- **Aislamiento entre negocios:** claves foráneas compuestas, y triggers que impiden cambiar columnas protegidas (rol, estado del negocio, dueño).
- **Validación en el servidor:** cada server action vuelve a comprobar la sesión y el rol, y valida con Zod. Ocultar un botón en la interfaz nunca es la única protección.
- **Auditoría:** triggers registran altas, aprobaciones, cambios de rol, activaciones y cambios de categorías y configuración.
- La clave secreta solo se lee en `src/lib/supabase/admin.ts` (`server-only`).

## Limitaciones conocidas

- **Correo:** los correos de autenticación los envía Supabase Auth con las plantillas en español. Las notificaciones de reservas aparecen **dentro de la app** (la campana). No se envían correos ni SMS de reservas: harían falta un proveedor (Resend, Twilio…) y un worker que escuche la tabla `notifications`.
- **Pagos:** no se procesan. El precio se muestra y se usa en las estadísticas.
- **Conversión de divisas:** no hay. Los totales de distintas monedas se muestran por separado.
