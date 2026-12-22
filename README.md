# Tempo

Tempo es una plataforma de citas para múltiples negocios.

- **Clientes**: buscan un negocio, eligen servicio, profesional y una hora libre, y reservan en línea.
- **Negocios**: gestionan su agenda, equipo, servicios, clientes y estadísticas desde su propio panel.
- **Administrador de la plataforma**: aprueba y modera negocios, y gestiona usuarios, categorías y la configuración general.

La interfaz está en **español**, y cada negocio elige su **moneda**.

Construida con:

- **Next.js 16** (App Router, Cache Components), **React 19**, **TypeScript** y **Tailwind CSS 4**.
- **PostgreSQL** (pensado para el Postgres de **Railway**), accedido con `postgres.js`.
- Autenticación propia: contraseñas con bcrypt y sesiones firmadas en cookie.
- **Zod** y **React Hook Form**.

No depende de ningún servicio externo: la app y la base de datos viven en Railway.

---

## Despliegue en Railway

Necesitas un proyecto de Railway con dos servicios:

- **Postgres**: la base de datos.
- **TEMPO**: la app, desplegada desde este repositorio de GitHub.

### 1. Variables del servicio de la app

En el servicio **TEMPO → Variables**:

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (referencia al servicio Postgres; Railway la rellena sola) |
| `AUTH_SECRET` | Un texto aleatorio de 32 caracteres o más (ver abajo). No lo cambies después |
| `NEXT_PUBLIC_SITE_URL` | `https://${{RAILWAY_PUBLIC_DOMAIN}}`, o tu dominio propio |
| `ADMIN_EMAIL` | Tu correo: al registrarte con él, tu cuenta será administradora |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` | `false` (o `true` si cargas los datos de demo) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Opcionales: correos con [Resend](https://resend.com) (ver *Correos con Resend*) |

Para generar `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Railway sugiere estas mismas variables a partir de `.env.example`. Las sugerencias ya traen los valores correctos para Railway, salvo `AUTH_SECRET`, que tienes que pegar tú.

### 2. Dominio y despliegue

1. En **TEMPO → Settings → Networking → Generate Domain**, crea el dominio público.
2. En **TEMPO → Settings → Source**, comprueba la rama que se despliega (`main` cuando fusiones el PR).
3. Despliega.

En cada despliegue (`railway.json`):

- **Compilación:** `npm run build`. No necesita la base de datos.
- **Arranque:** `npm run start`.
  - Primero aplica las migraciones pendientes, que crean o actualizan las tablas. La primera vez crea todo, incluidas 10 categorías base. Después solo aplica lo nuevo, y un bloqueo evita que dos instancias migren a la vez.
  - Luego arranca la app.
- **Health check:** `/api/health`. Ábrelo en el navegador para ver si la app llega a la base de datos y cuántas migraciones hay aplicadas (`"database":{"status":"ok","migrations":7}`).

### Correos con Resend

Tempo envía estos correos, con el logo, el color y el nombre del negocio:

- **Al cliente:** confirmación de la reserva (con archivo de calendario y botón de Google Calendar), confirmación cuando el negocio acepta una solicitud, **recordatorio** antes de la cita (por defecto 24 h; se cambia en *Ajustes → Políticas de reserva*), aviso si el negocio mueve o cancela la cita, y petición de opinión después de la visita.
- **Al negocio** (dueño y gerentes): cada reserva nueva (se puede desactivar), y las cancelaciones y cambios que hagan los clientes.
- **De la plataforma:** recuperar contraseña e invitaciones al equipo.

Los correos de citas se guardan en una cola (`email_events`) y un proceso del propio servidor los envía cada minuto, con reintentos. No hace falta configurar nada más en Railway.

1. En [resend.com/domains](https://resend.com/domains), añade tu dominio y crea los registros DNS que te indica. Espera a que aparezca como *Verified*.
2. En [resend.com/api-keys](https://resend.com/api-keys), crea una API key con permiso *Sending access*.
3. En Railway, añade `RESEND_API_KEY` con esa clave y `EMAIL_FROM` con un remitente de tu dominio, por ejemplo `Tempo <citas@tudominio.com>`. El nombre que ve el cliente es el del negocio.
4. Tras el despliegue, entra en **Administración → Configuración** y pulsa **Enviar correo de prueba**. Si algo falla, verás el motivo que da Resend.

Sin dominio verificado puedes probar dejando `EMAIL_FROM` vacío: se usa `onboarding@resend.dev`, que solo entrega a la dirección de tu cuenta de Resend. Las respuestas de los clientes a los correos de una cita van al correo del negocio.

### Precio en la página de inicio

En **Administración → Configuración → Precio en la página de inicio** pones el precio tal como quieres que se vea (p. ej. `RD$ 1,500`), el periodo, una nota opcional («Primer mes gratis») y tu WhatsApp de ventas. Si dejas el precio vacío, la portada muestra «Precio según tu negocio» con un botón para escribirte. El cobro lo gestionas tú.

### 3. Primer administrador

Pon tu correo en la variable `ADMIN_EMAIL` y regístrate en la app con ese correo: tu cuenta será administradora. Si ya estabas registrado, se aplica en el siguiente arranque. También puedes hacerlo desde tu PC con `npm run db:admin -- tu@correo.com`.

En `/admin/settings` puedes fijar la zona horaria y la moneda que se proponen a los negocios nuevos.

### Datos de demostración (opcional)

Para probar con negocios y citas de ejemplo, carga el seed **una sola vez** en una base vacía recién migrada:

```bash
npm run db:seed
```

Crea cuentas con la contraseña conocida `Password123!`, así que no lo hagas en una instalación real.

---

## Desarrollo en tu PC

Requisitos: Node 20.9 o superior y una base de datos PostgreSQL. Lo más sencillo es usar la de Railway: en el servicio **Postgres → Variables**, copia `DATABASE_PUBLIC_URL`.

Para no tocar los datos reales, crea una base de datos aparte para desarrollo en el mismo servidor. Railway: servicio Postgres → **Data → SQL**, o cualquier cliente SQL:

```sql
create database tempo_dev;
```

Luego, en la carpeta del proyecto:

```bash
npm install
```
```bash
cp .env.example .env.local
```

Edita `.env.local`. Guárdalo en UTF-8: si lo guardas en UTF-16, que es lo que produce `>` en Windows PowerShell 5, no se puede leer.

```
DATABASE_URL=postgresql://postgres:CONTRASEÑA@HOST.proxy.rlwy.net:PUERTO/tempo_dev
AUTH_SECRET=cualquier-texto-de-al-menos-32-caracteres-para-desarrollo
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true
```

Y arranca:

```bash
npm run db:reset
```
```bash
npm run dev
```

Abre http://localhost:3000. `db:reset` borra la base de datos de `DATABASE_URL`, aplica las migraciones y carga los datos de demo. **Nunca lo ejecutes contra la base de producción.**

### Cuentas de demostración

Todas usan la contraseña `Password123!`:

| Rol | Correo | Notas |
| --- | --- | --- |
| Administrador | `admin@tempo.app` | Todo lo que hay en `/admin` |
| Dueño de negocio | `owner@tempo.app` | *Atelier Barber Co.* (CDMX, MXN) y *Estudio Lumen Fotografía* (Barcelona, EUR) |
| Cliente | `customer@tempo.app` | Citas pasadas y próximas |

Hay un negocio pendiente de aprobación (*Meridian Asesores*, ARS) y uno suspendido (*Glow Brow Bar*).

### Comandos de base de datos

Todos usan el `DATABASE_URL` de `.env.local` (o del entorno):

| Comando | Qué hace |
| --- | --- |
| `npm run db:migrate` | Aplica las migraciones pendientes de `db/migrations` |
| `npm run db:seed` | Carga los datos de demostración (`db/seed.sql`) |
| `npm run db:reset` | Borra todo, migra y carga la demo. Solo para desarrollo |
| `npm run db:admin -- correo` | Da el rol de administrador a una cuenta existente |

Para ejecutar un comando contra la base de Railway desde tu PC, pon en `DATABASE_URL` la `DATABASE_PUBLIC_URL` del servicio Postgres.

---

## Variables de entorno

| Variable | Obligatoria | Para qué |
| --- | --- | --- |
| `DATABASE_URL` | sí | Conexión a PostgreSQL |
| `AUTH_SECRET` | sí (en producción) | Firma las cookies de sesión. Mínimo 32 caracteres |
| `NEXT_PUBLIC_SITE_URL` | recomendada | URL pública para enlaces de correos y calendario. En Railway, si falta, se usa el dominio público |
| `ADMIN_EMAIL` | no | La cuenta con este correo es administradora de la plataforma |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` | no | `true` muestra las cuentas de demo en `/login` |
| `RESEND_API_KEY` | no | Envía los correos con Resend |
| `EMAIL_FROM` | no | Remitente, p. ej. `Tempo <citas@tudominio.com>`, de un dominio verificado en Resend |
| `SMTP_URL` | no | Alternativa a Resend: cualquier servidor SMTP (necesita `EMAIL_FROM`) |
| `DISABLE_EMAIL_WORKER` | no | `true` desactiva el envío automático cada minuto (si usas varias réplicas, déjalo activo solo en una; aunque dos a la vez no duplican correos) |
| `DATABASE_POOL_SIZE` | no | Conexiones simultáneas a Postgres (por defecto 10) |

Las variables `NEXT_PUBLIC_*` se incrustan al compilar: si las cambias, vuelve a desplegar.

---

## Qué incluye

**Público:** página de inicio para negocios, directorio con búsqueda y categorías, página de cada negocio (fotos, opiniones, WhatsApp, Instagram, cómo llegar, color de marca), flujo de reserva, términos de uso y política de privacidad.

**Reserva:** servicio → profesional (o *cualquiera disponible*) → fecha → hora → confirmación, con descarga `.ics`.

- Solo se ofrecen horarios realmente libres, calculados en la zona horaria del negocio.
- Se tienen en cuenta el horario y los cierres del negocio, el horario, los descansos y las ausencias de cada profesional, las citas existentes, la duración y el margen de cada servicio, la antelación mínima y la ventana de reserva.
- **Sin cuenta:** el cliente reserva solo con nombre y teléfono (correo opcional). Recibe un enlace privado `/cita/…` para ver, cambiar o cancelar su cita; si deja correo y hay SMTP, también se lo enviamos. Solo se guarda el hash del enlace. Hay límites anti abuso (3 citas próximas por cliente invitado y negocio) y cada negocio puede desactivarlo en *Ajustes → Políticas de reserva*.
- **Horario flexible:** al reservar, el cliente puede marcar «Mi horario es flexible». Solo entonces el negocio puede mover la cita a otra hora o profesional, y el cliente recibe un aviso. Las citas de horario fijo llevan un candado en el calendario y solo el cliente puede cambiarlas. La regla se aplica en la base de datos, no solo en la interfaz.

**Cuentas:** registro, inicio de sesión (con límite de intentos fallidos) y recuperación de contraseña por correo con enlaces de un solo uso. También cambio de contraseña, perfil con foto y eliminación de la cuenta.

**Cliente (`/account`):** citas próximas y pasadas, cambiar o cancelar dentro de los plazos del negocio, y notificaciones.

**Negocio (`/dashboard`):**

- Resumen y citas.
- Calendario (día, semana o mes; en el móvil abre en vista de día; arrastrar para mover las citas flexibles, clic para reservar).
- Servicios, equipo (horarios, descansos, ausencias), clientes con notas privadas e importación desde CSV, opiniones y estadísticas.
- Acceso al panel para el equipo por invitación (gerente o equipo) y sincronización con Google Calendar, iPhone u Outlook mediante un enlace privado.
- Botón «Recordar por WhatsApp» con el mensaje ya escrito.
- Perfil con logo, portada, fotos, color de marca, WhatsApp, Instagram y moneda; ajustes de horario, cierres, políticas y recordatorios.
- Se puede instalar en el móvil como una app (Añadir a pantalla de inicio).

**Administración (`/admin`):**

- Aprobación y moderación de negocios (se avisa al dueño).
- Usuarios: rol, y activar o desactivar cuentas (una cuenta desactivada pierde el acceso al instante).
- Categorías, moderación de opiniones y estadísticas por moneda.
- Registro de actividad y configuración.

## Monedas

- Cada negocio elige su moneda al crearse y la puede cambiar en su perfil.
- Cada cita guarda precio **y moneda**, así que cambiar la moneda no altera el historial.
- Los importes se escriben con el formato de cada moneda: `$1,080` (MXN), `$143.000` (CLP), `90 €` (EUR), `RD$5,350` (DOP).
- Las estadísticas de la plataforma nunca suman monedas distintas.

---

## Arquitectura

```
src/
  app/            rutas (App Router); api/health, api/upload, api/media/[id]
  actions/        server actions: validan con Zod y vuelven a comprobar permisos
  components/     ui/, layout/, booking/, dashboard/, admin/, charts/
  lib/
    db.ts         cliente PostgreSQL y ejecución con el rol de cada visitante
    auth.ts       usuario actual, negocios del usuario, comprobaciones de permisos
    session*.ts   cookies de sesión firmadas (HS256)
    email.ts      envío de correos por SMTP
    media.ts      imágenes guardadas en la base de datos
    queries/      lecturas de solo servidor
    validation/   esquemas Zod con mensajes en español
  proxy.ts        redirige a /login las zonas privadas si no hay sesión
db/
  migrations/     esquema, seguridad (RLS), motor de agenda, vistas, auditoría
  seed.sql        datos de demostración
scripts/db.mjs    migrate / seed / reset / admin
railway.json      compilación, arranque y health check
```

- **Seguridad en la base de datos.** La app se conecta como dueña de la base de datos. En cada petición abre una transacción, cambia al rol `anon` o `authenticated` y guarda el id del usuario, que las políticas leen con `auth.uid()`. Así las políticas de **Row Level Security** se aplican en cada consulta: un cliente solo ve sus citas y un negocio solo sus datos, aunque hubiera un fallo en el código de la app.
- **El motor de agenda vive en Postgres.** Calcular horarios, reservar, cambiar, cancelar y cambiar estados son funciones `SECURITY DEFINER` que validan permisos, políticas y disponibilidad en una sola transacción.
- **Imposible reservar dos veces el mismo hueco.** Una restricción de exclusión (`btree_gist`) rechaza cualquier solapamiento, incluso entre reservas simultáneas.
- **Contraseñas** con bcrypt (`pgcrypto`). Los enlaces de recuperación son de un solo uso, caducan en una hora y solo se guarda su hash.
- **Imágenes** (logos, portadas, fotos) en la tabla `media`, servidas desde `/api/media/<id>` con caché permanente. Quién puede subir qué lo deciden también las políticas RLS.
- **Auditoría:** triggers registran altas, aprobaciones, cambios de rol, activaciones y cambios de configuración.

## Limitaciones conocidas

- **Correos:** necesitan Resend (o SMTP). Sin ellos, las notificaciones solo aparecen dentro de la app. No hay verificación del correo al registrarse.
- **WhatsApp:** hay botones y enlaces de WhatsApp, pero no envío automático de mensajes (requiere la API de WhatsApp Business de Meta, con coste por mensaje).
- **Pagos y facturación:** no se procesan pagos ni depósitos, y no hay planes de suscripción para los negocios. Los precios se muestran y se usan en las estadísticas.
- **Textos legales:** los términos y la política de privacidad son una base general; revísalos con un abogado para tu país antes de vender.
- **Conversión de divisas:** no hay. Los totales de distintas monedas se muestran por separado.
- **Imágenes:** viven en Postgres, lo cual es adecuado para logos y fotos de perfil (máximo 2–5 MB cada una). Si algún día guardas muchas imágenes grandes, conviene moverlas a un almacenamiento de objetos.
