-- =============================================================================
-- Development seed data. Loaded by `npm run db:seed` (and `npm run db:reset`).
--
-- Demo accounts (password for every seeded account: Password123!)
--   admin@tempo.app     Platform administrator
--   owner@tempo.app     Owns "Atelier Barber Co." (MXN) and "Estudio Lumen Fotografía" (EUR)
--   customer@tempo.app  Customer with past and upcoming bookings
--   <first>.<last>@example.com  Other owners and customers
--
-- Appointments are generated relative to now(), so dashboards always show a
-- realistic past (completed / cancelled / no-shows) and future (confirmed /
-- pending) for every active business.
-- =============================================================================

select setseed(0.42);

-- -----------------------------------------------------------------------------
-- Helper: create a confirmed email/password user (profile is created by trigger)
-- -----------------------------------------------------------------------------
create or replace function pg_temp.seed_user(p_email text, p_name text, p_type text default 'customer', p_phone text default null)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, encrypted_password, raw_user_meta_data, created_at)
  values (
    v_id, p_email,
    extensions.crypt('Password123!', extensions.gen_salt('bf', 6)),
    jsonb_build_object('full_name', p_name, 'account_type', p_type, 'phone', p_phone),
    now() - (random() * interval '120 days')
  );
  update public.profiles
     set created_at = (select created_at from auth.users where id = v_id)
   where id = v_id;
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Categories
-- -----------------------------------------------------------------------------
-- The base categories come from migration 6 (default_categories).


-- -----------------------------------------------------------------------------
-- People
-- -----------------------------------------------------------------------------
do $$
declare
  v_admin uuid;
begin
  v_admin := pg_temp.seed_user('admin@tempo.app', 'Alejandra Morales', 'customer', '+52 55 5555 0100');
  update public.profiles set role = 'admin', timezone = 'America/Mexico_City' where id = v_admin;
end $$;

select pg_temp.seed_user('owner@tempo.app',            'Marco Beltrán',      'business', '+52 55 5555 0142');
select pg_temp.seed_user('camila.laurent@example.com', 'Camila Laurent',     'business', '+34 91 555 0177');
select pg_temp.seed_user('paula.sanchez@example.com',  'Dra. Paula Sánchez', 'business', '+57 300 555 0190');
select pg_temp.seed_user('daniel.ortega@example.com',  'Dr. Daniel Ortega',  'business', '+56 9 5555 0123');
select pg_temp.seed_user('ana.torres@example.com',     'Ana Lucía Torres',   'business', '+51 987 555 165');
select pg_temp.seed_user('mai.nguyen@example.com',     'Mai Nguyen',         'business', '+1 305 555 0111');
select pg_temp.seed_user('jordan.reyes@example.com',   'Jordan Reyes',       'business', '+52 33 5555 0134');
select pg_temp.seed_user('victor.alvarez@example.com', 'Víctor Álvarez',     'business', '+1 809 555 0158');
select pg_temp.seed_user('elena.prieto@example.com',   'Elena Prieto',       'business', '+54 11 5555 0102');
select pg_temp.seed_user('sofia.martin@example.com',   'Sofía Martín',       'business', '+1 787 555 0119');

select pg_temp.seed_user('customer@tempo.app', 'Jaime Rivera', 'customer', '+52 55 5555 0148');

do $$
declare
  v_first text[] := array['Valentina','Mateo','Sofía','Santiago','Isabella','Sebastián','Camila','Diego','Lucía','Nicolás',
                          'Mariana','Samuel','Daniela','Alejandro','Gabriela','Emiliano','Victoria','Tomás','Renata','Martín',
                          'Paula','Joaquín','Natalia','Andrés','Fernanda','Gabriel','Carolina','Leonardo','Elena','Rodrigo',
                          'Ximena','Javier','Andrea','Pablo','Regina','Felipe','Julieta','Adrián','Abril','Julián'];
  v_last  text[] := array['García','Rodríguez','Martínez','Hernández','López','González','Pérez','Sánchez','Ramírez','Torres',
                          'Flores','Rivera','Gómez','Díaz','Cruz','Morales','Reyes','Ortiz','Gutiérrez','Chávez',
                          'Ramos','Ruiz','Vargas','Castillo','Jiménez','Moreno','Romero','Herrera','Medina','Aguilar',
                          'Vega','Castro','Mendoza','Silva','Rojas','Navarro','Delgado','Guerrero','Ríos','Fuentes'];
  i int;
begin
  for i in 1..40 loop
    perform pg_temp.seed_user(
      lower(translate(v_first[i] || '.' || v_last[i], 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN')) || '@example.com',
      v_first[i] || ' ' || v_last[i], 'customer',
      '+52 ' || (33 + floor(random() * 60))::int || ' 5555 0' || lpad((100 + i)::text, 3, '0'));
  end loop;
end $$;

update public.profiles set timezone = 'America/Mexico_City' where email in ('customer@tempo.app', 'owner@tempo.app');

-- A Spanish-speaking platform: Mexico City and pesos as the defaults for new businesses.
update public.platform_settings set default_timezone = 'America/Mexico_City', default_currency = 'MXN';

-- -----------------------------------------------------------------------------
-- Businesses
-- -----------------------------------------------------------------------------
create temporary table seed_business (
  slug text, owner_email text, category text, name text, tagline text, description text,
  address text, city text, region text, postal text, country text, tz text, currency text,
  price_rate numeric, price_step numeric, status public.business_status,
  phone text, email text, website text, hours jsonb, auto_confirm boolean
);

-- Prices below are written in US dollars and converted with price_rate,
-- rounded to price_step, so every business shows realistic local prices.
insert into seed_business values
('atelier-barber-co', 'owner@tempo.app', 'barbershop', 'Atelier Barber Co.',
 'Cortes de precisión y afeitado con toalla caliente en la Roma.',
 'Una barbería de barrio hecha con oficio. Cada corte empieza con una consulta y termina con toalla caliente y repaso con navaja. Sal con la mejor versión de ti.',
 'Calle Orizaba 101, Roma Norte', 'Ciudad de México', 'CDMX', '06700', 'México', 'America/Mexico_City', 'MXN', 18, 10, 'active',
 '+52 55 5555 0142', 'hola@atelierbarber.mx', 'https://atelierbarber.mx',
 '[[1,"09:00","19:00"],[2,"09:00","19:00"],[3,"09:00","19:00"],[4,"09:00","20:00"],[5,"09:00","20:00"],[6,"10:00","17:00"]]', true),
('maison-belle-salon', 'camila.laurent@example.com', 'beauty-salon', 'Maison Belle Salón',
 'Color, corte y peinado con un toque parisino.',
 'Maison Belle es un estudio de peluquería especializado en color natural, balayage y corte de precisión. Nuestros estilistas se formaron en París y Londres y solo usan productos limpios y de baja toxicidad.',
 'Calle de Serrano 48', 'Madrid', 'Madrid', '28001', 'España', 'Europe/Madrid', 'EUR', 0.95, 1, 'active',
 '+34 91 555 0177', 'hola@maisonbelle.es', 'https://maisonbelle.es',
 '[[2,"10:00","19:00"],[3,"10:00","19:00"],[4,"10:00","20:00"],[5,"10:00","20:00"],[6,"09:00","18:00"]]', false),
('northside-family-clinic', 'paula.sanchez@example.com', 'medical', 'Clínica Familiar Norte',
 'Medicina familiar sin prisas para toda la familia.',
 'Médicos de familia certificados que ofrecen chequeos anuales, consultas por enfermedad, vacunación y control de enfermedades crónicas. Citas disponibles en la misma semana.',
 'Carrera 15 # 93-60', 'Bogotá', 'Cundinamarca', '110221', 'Colombia', 'America/Bogota', 'COP', 4000, 1000, 'active',
 '+57 601 555 0190', 'recepcion@clinicanorte.co', 'https://clinicanorte.co',
 '[[1,"08:00","17:00"],[2,"08:00","17:00"],[3,"08:00","17:00"],[4,"08:00","17:00"],[5,"08:00","15:00"]]', false),
('brightline-dental', 'daniel.ortega@example.com', 'dental', 'Brightline Dental',
 'Odontología moderna y amable en Providencia.',
 'De limpiezas de rutina a ortodoncia invisible y blanqueamiento, Brightline combina la última tecnología con una experiencia tranquila y sin juicios.',
 'Av. Providencia 1208', 'Santiago', 'Región Metropolitana', '7500000', 'Chile', 'America/Santiago', 'CLP', 950, 1000, 'active',
 '+56 2 2555 0123', 'sonrisa@brightline.cl', 'https://brightline.cl',
 '[[1,"08:00","17:00"],[2,"08:00","17:00"],[3,"08:00","17:00"],[4,"08:00","17:00"],[5,"08:00","14:00"]]', true),
('clearwater-therapy', 'ana.torres@example.com', 'therapy', 'Clearwater Terapia',
 'Terapeutas colegiados para personas y parejas.',
 'Terapia basada en la evidencia para ansiedad, depresión, cambios vitales y relaciones. Sesiones presenciales en Miraflores, también por la tarde.',
 'Av. José Larco 812', 'Lima', 'Lima', '15074', 'Perú', 'America/Lima', 'PEN', 3.8, 5, 'active',
 '+51 1 555 0165', 'cuidado@clearwater.pe', 'https://clearwater.pe',
 '[[1,"09:00","20:00"],[2,"09:00","20:00"],[3,"09:00","20:00"],[4,"09:00","20:00"],[5,"09:00","16:00"]]', false),
('lotus-nail-spa', 'mai.nguyen@example.com', 'nails-spa', 'Lotus Nail & Spa',
 'Manicura, pedicura y masajes en un espacio tranquilo.',
 'Esterilización de nivel hospitalario, esmaltes no tóxicos y tratamientos pensados para que bajes el ritmo. Tarjetas de regalo disponibles.',
 '901 Lincoln Road', 'Miami Beach', 'FL', '33139', 'Estados Unidos', 'America/New_York', 'USD', 1, 1, 'active',
 '+1 305 555 0111', 'relax@lotusnailspa.com', 'https://lotusnailspa.com',
 '[[0,"11:00","17:00"],[1,"10:00","19:00"],[2,"10:00","19:00"],[3,"10:00","19:00"],[4,"10:00","20:00"],[5,"10:00","20:00"],[6,"09:00","19:00"]]', true),
('forge-strength', 'jordan.reyes@example.com', 'fitness', 'Forge Entrenamiento',
 'Entrenamiento de fuerza personalizado, uno a uno.',
 'Entrenamiento privado de fuerza, movilidad y rendimiento. Cada programa empieza con una evaluación y se adapta a tus objetivos.',
 'Av. Chapultepec 480', 'Guadalajara', 'Jalisco', '44160', 'México', 'America/Mexico_City', 'MXN', 18, 10, 'active',
 '+52 33 5555 0134', 'entrena@forge.mx', 'https://forge.mx',
 '[[1,"06:00","20:00"],[2,"06:00","20:00"],[3,"06:00","20:00"],[4,"06:00","20:00"],[5,"06:00","18:00"],[6,"08:00","12:00"]]', true),
('precision-auto-works', 'victor.alvarez@example.com', 'automotive', 'Taller Precisión',
 'Servicio honesto y diagnóstico desde 2009.',
 'Técnicos certificados para mantenimiento, frenos, diagnóstico y detallado. Reserva tu turno y te devolvemos el auto el mismo día.',
 'Av. Winston Churchill 1099', 'Santo Domingo', 'Distrito Nacional', '10148', 'República Dominicana', 'America/Santo_Domingo', 'DOP', 60, 50, 'active',
 '+1 809 555 0158', 'servicio@tallerprecision.do', 'https://tallerprecision.do',
 '[[1,"07:30","17:30"],[2,"07:30","17:30"],[3,"07:30","17:30"],[4,"07:30","17:30"],[5,"07:30","17:30"],[6,"08:00","13:00"]]', true),
('studio-lumen', 'owner@tempo.app', 'photography', 'Estudio Lumen Fotografía',
 'Retratos y fotos profesionales con luz natural.',
 'Un estudio de luz natural en Gràcia para fotos de perfil profesional, retratos y pequeñas sesiones de producto. Peluquería y maquillaje bajo petición.',
 'Carrer de Verdi 32', 'Barcelona', 'Cataluña', '08012', 'España', 'Europe/Madrid', 'EUR', 0.95, 5, 'active',
 '+34 93 555 0181', 'estudio@lumen.photo', 'https://lumen.photo',
 '[[2,"10:00","18:00"],[3,"10:00","18:00"],[4,"10:00","18:00"],[5,"10:00","18:00"],[6,"10:00","16:00"]]', false),
('meridian-advisory', 'elena.prieto@example.com', 'consulting', 'Meridian Asesores',
 'Planificación financiera independiente y estrategia profesional.',
 'Asesores independientes que ayudan a profesionales a planificar sus finanzas y su carrera con claridad.',
 'Av. Santa Fe 1460', 'Buenos Aires', 'CABA', 'C1060', 'Argentina', 'America/Argentina/Buenos_Aires', 'ARS', 1000, 1000, 'pending',
 '+54 11 5555 0102', 'hola@meridian.com.ar', 'https://meridian.com.ar',
 '[[1,"09:00","17:00"],[2,"09:00","17:00"],[3,"09:00","17:00"],[4,"09:00","17:00"]]', false),
('glow-brow-bar', 'sofia.martin@example.com', 'beauty-salon', 'Glow Brow Bar',
 'Cejas, pestañas y retoques rápidos.',
 'Diseño exprés de cejas, tinte y lifting de pestañas.',
 '255 Calle Loíza', 'San Juan', 'PR', '00911', 'Puerto Rico', 'America/Puerto_Rico', 'USD', 1, 1, 'suspended',
 '+1 787 555 0119', 'hola@glowbrowbar.com', null,
 '[[1,"10:00","18:00"],[2,"10:00","18:00"],[3,"10:00","18:00"],[4,"10:00","18:00"],[5,"10:00","18:00"]]', true);

insert into public.businesses (owner_id, slug, name, tagline, description, category_id, email, phone, website,
                               address_line, city, region, postal_code, country, timezone, currency, status, status_reason, created_at)
select p.id, sb.slug, sb.name, sb.tagline, sb.description, c.id, sb.email, sb.phone, sb.website,
       sb.address, sb.city, sb.region, sb.postal, sb.country, sb.tz, sb.currency, sb.status,
       case when sb.status = 'suspended' then 'Suspendido mientras revisamos quejas de clientes.' end,
       now() - interval '200 days' + (random() * interval '60 days')
from seed_business sb
join public.profiles p on p.email = sb.owner_email
join public.business_categories c on c.slug = sb.category;

update public.businesses set created_at = now() - interval '3 days' where slug = 'meridian-advisory';

insert into public.business_members (business_id, user_id, role)
select b.id, b.owner_id, 'owner' from public.businesses b;

insert into public.business_settings (business_id, auto_confirm, min_notice_minutes, cancellation_window_hours,
                                      reschedule_window_hours, booking_policy_text, slot_interval_minutes)
select b.id, sb.auto_confirm,
       case when c.slug in ('medical', 'dental', 'therapy') then 240 else 60 end,
       case when c.slug in ('therapy', 'photography') then 48 else 24 end,
       case when c.slug in ('therapy', 'photography') then 48 else 12 end,
       case
         when c.slug = 'therapy' then 'Las sesiones canceladas con menos de 48 horas de aviso se cobran completas. Llega cinco minutos antes.'
         when c.slug in ('medical', 'dental') then 'Trae tu tarjeta del seguro y llega diez minutos antes para completar el registro.'
         when c.slug = 'automotive' then 'Citas de entrega: llega a la hora reservada; te avisaremos por mensaje cuando tu vehículo esté listo.'
         else 'Llega unos minutos antes. Si llegas tarde, puede que haya que acortar o reprogramar la cita.'
       end,
       case when c.slug in ('therapy', 'photography', 'consulting') then 30 else 15 end
from public.businesses b
join seed_business sb on sb.slug = b.slug
join public.business_categories c on c.id = b.category_id;

insert into public.business_hours (business_id, weekday, opens_at, closes_at)
select b.id, (h ->> 0)::smallint, (h ->> 1)::time, (h ->> 2)::time
from public.businesses b
join seed_business sb on sb.slug = b.slug
cross join lateral jsonb_array_elements(sb.hours) h;

-- -----------------------------------------------------------------------------
-- Services: (business slug, name, category, description, price, duration, buffer)
-- -----------------------------------------------------------------------------
insert into public.services (business_id, name, category, description, price_cents, duration_minutes, buffer_minutes, sort_order)
select b.id, s.name, s.cat, s.descr,
       (round(s.price * sb.price_rate / sb.price_step) * sb.price_step * 100)::int,
       s.dur, s.buf, s.ord
from (values
  ('atelier-barber-co', 'Corte de autor', 'Cortes', 'Consulta, corte de precisión, lavado y peinado, con toalla caliente al final.', 55, 45, 5, 1),
  ('atelier-barber-co', 'Degradado a piel', 'Cortes', 'Degradado a piel perfecto, parte superior a tijera y contornos a navaja.', 60, 45, 5, 2),
  ('atelier-barber-co', 'Afeitado con toalla caliente', 'Afeitado', 'Afeitado tradicional a navaja con aceite previo y tres toallas calientes.', 45, 30, 5, 3),
  ('atelier-barber-co', 'Perfilado de barba', 'Barba', 'Diseño de barba, contornos a navaja y aceite acondicionador.', 30, 20, 5, 4),
  ('atelier-barber-co', 'Corte y afeitado', 'Paquetes', 'Corte de autor más afeitado completo con toalla caliente.', 90, 75, 5, 5),
  ('atelier-barber-co', 'Corte infantil', 'Cortes', 'Para caballeros menores de 12 años.', 35, 30, 5, 6),
  ('maison-belle-salon', 'Corte y secado', 'Cortes', 'Consulta, lavado, corte de precisión y secado.', 95, 60, 10, 1),
  ('maison-belle-salon', 'Balayage', 'Color', 'Color natural pintado a mano, con matiz y secado incluidos.', 260, 180, 15, 2),
  ('maison-belle-salon', 'Retoque de raíz', 'Color', 'Color en las raíces en un solo proceso.', 110, 90, 10, 3),
  ('maison-belle-salon', 'Brushing', 'Peinado', 'Lavado y brushing de la casa.', 65, 45, 5, 4),
  ('maison-belle-salon', 'Tratamiento reparador', 'Tratamientos', 'Tratamiento intensivo reconstructor para cabello dañado.', 75, 30, 5, 5),
  ('northside-family-clinic', 'Chequeo anual', 'Prevención', 'Examen anual completo con órdenes de laboratorio y revisión de pruebas.', 180, 45, 15, 1),
  ('northside-family-clinic', 'Consulta por enfermedad', 'Consulta', 'Valoración y tratamiento de síntomas o enfermedades nuevas.', 120, 20, 10, 2),
  ('northside-family-clinic', 'Consulta de seguimiento', 'Seguimiento', 'Revisión de resultados, ajuste de medicación y próximos pasos.', 95, 20, 10, 3),
  ('northside-family-clinic', 'Vacunación', 'Prevención', 'Vacunas de gripe, COVID-19, tétanos y de viaje.', 40, 15, 5, 4),
  ('brightline-dental', 'Limpieza y revisión', 'Prevención', 'Limpieza profesional, pulido, revisión y radiografías si hacen falta.', 150, 60, 15, 1),
  ('brightline-dental', 'Blanqueamiento dental', 'Estética', 'Blanqueamiento en consulta: hasta ocho tonos más claro.', 450, 90, 15, 2),
  ('brightline-dental', 'Empaste', 'Restauración', 'Empaste de resina del color del diente.', 220, 45, 15, 3),
  ('brightline-dental', 'Consulta de ortodoncia invisible', 'Ortodoncia', 'Escaneo 3D y revisión del plan de tratamiento.', 0, 30, 10, 4),
  ('clearwater-therapy', 'Terapia individual (50 min)', 'Individual', 'Sesión individual con un terapeuta colegiado.', 160, 50, 10, 1),
  ('clearwater-therapy', 'Terapia de pareja (80 min)', 'Pareja', 'Sesión extendida para parejas con el método Gottman.', 230, 80, 10, 2),
  ('clearwater-therapy', 'Consulta inicial', 'Individual', 'Una conversación de 30 minutos para ver si encajamos.', 0, 30, 0, 3),
  ('lotus-nail-spa', 'Manicura clásica', 'Uñas', 'Limado, cuidado de cutículas, masaje y esmalte.', 30, 30, 5, 1),
  ('lotus-nail-spa', 'Manicura en gel', 'Uñas', 'Esmalte en gel de larga duración con cuidado de cutículas.', 45, 45, 5, 2),
  ('lotus-nail-spa', 'Pedicura spa', 'Uñas', 'Baño, exfoliación, mascarilla, masaje y esmalte.', 55, 50, 10, 3),
  ('lotus-nail-spa', 'Masaje sueco (60 min)', 'Masajes', 'Masaje relajante de cuerpo completo.', 110, 60, 15, 4),
  ('lotus-nail-spa', 'Facial hidratante', 'Piel', 'Limpieza profunda, exfoliación y mascarilla hidratante.', 95, 50, 10, 5),
  ('forge-strength', 'Entrenamiento personal (60 min)', 'Entrenamiento', 'Sesión de fuerza guiada con programación.', 95, 60, 0, 1),
  ('forge-strength', 'Entrenamiento personal (30 min)', 'Entrenamiento', 'Sesión centrada en técnica y acondicionamiento.', 55, 30, 0, 2),
  ('forge-strength', 'Evaluación de movimiento', 'Evaluación', 'Evaluación de movilidad, fuerza y objetivos para clientes nuevos.', 75, 45, 15, 3),
  ('forge-strength', 'Asesoría nutricional', 'Asesoría', 'Plan de nutrición práctico y acompañamiento de hábitos.', 80, 45, 0, 4),
  ('precision-auto-works', 'Cambio de aceite y filtro', 'Mantenimiento', 'Aceite sintético, filtro e inspección de 21 puntos.', 89, 45, 15, 1),
  ('precision-auto-works', 'Revisión de frenos', 'Frenos', 'Revisión de pastillas, discos, líquido y pinzas, con presupuesto.', 59, 60, 15, 2),
  ('precision-auto-works', 'Diagnóstico de motor', 'Diagnóstico', 'Diagnóstico por computadora y prueba en ruta con técnico.', 129, 90, 15, 3),
  ('precision-auto-works', 'Detallado completo', 'Detallado', 'Detallado interior y exterior con encerado a mano.', 249, 180, 30, 4),
  ('studio-lumen', 'Foto profesional de perfil', 'Perfil profesional', 'Sesión de 30 minutos, dos estilos y tres fotos retocadas.', 225, 30, 30, 1),
  ('studio-lumen', 'Sesión de retrato', 'Retratos', 'Sesión de retrato de una hora con luz natural.', 350, 60, 30, 2),
  ('studio-lumen', 'Fotos de equipo (por hora)', 'Empresas', 'Fotos de perfil para equipos en nuestro estudio.', 600, 120, 30, 3),
  ('meridian-advisory', 'Sesión de planificación financiera', 'Planificación', 'Revisión completa de objetivos, presupuesto e inversiones.', 300, 90, 15, 1),
  ('meridian-advisory', 'Llamada de estrategia profesional', 'Carrera', 'Planea tu siguiente paso con un asesor con experiencia.', 150, 60, 0, 2),
  ('glow-brow-bar', 'Diseño de cejas', 'Cejas', 'Diseño con cera y pinza.', 28, 20, 5, 1),
  ('glow-brow-bar', 'Lifting y tinte de pestañas', 'Pestañas', 'Lifting y tinte para pestañas naturales.', 85, 60, 10, 2)
) as s(slug, name, cat, descr, price, dur, buf, ord)
join public.businesses b on b.slug = s.slug
join seed_business sb on sb.slug = s.slug;

-- -----------------------------------------------------------------------------
-- Employees: (business slug, name, title, bio, color, weekdays, start, end, break start, break end)
-- -----------------------------------------------------------------------------
create temporary table seed_employee (
  slug text, name text, title text, bio text, color text, days int[], st time, en time, bs time, be time, services text[]
);

insert into seed_employee values
  ('atelier-barber-co', 'Marco Beltrán', 'Maestro barbero y dueño', 'Quince años detrás del sillón. Especialista en tijera clásica y afeitado a navaja.', '#0071E3', '{2,3,4,5,6}', '09:00', '18:00', '13:00', '13:45', null),
  ('atelier-barber-co', 'Diego Santos', 'Barbero sénior', 'Degradados, tapers y cortes con textura. Famoso por sus contornos impecables.', '#34C759', '{1,2,3,4,5}', '10:00', '19:00', '14:00', '14:30', '{"Corte de autor","Degradado a piel","Perfilado de barba","Corte infantil"}'),
  ('atelier-barber-co', 'Teo Valdés', 'Barbero', 'Cortes modernos y diseño de barba. Ideal para primeras visitas y niños.', '#FF9F0A', '{1,3,4,5,6}', '09:00', '17:00', '12:30', '13:00', '{"Corte de autor","Degradado a piel","Perfilado de barba","Corte infantil","Afeitado con toalla caliente"}'),
  ('maison-belle-salon', 'Camila Laurent', 'Directora creativa', 'Colorista formada en París, especialista en balayage y rubios naturales.', '#AF52DE', '{2,3,4,5,6}', '10:00', '19:00', '14:00', '14:30', null),
  ('maison-belle-salon', 'Inés Moreno', 'Estilista sénior', 'Cortes de precisión y peinados sin esfuerzo.', '#FF2D55', '{2,3,4,5}', '10:00', '19:00', '13:00', '13:30', '{"Corte y secado","Brushing","Tratamiento reparador"}'),
  ('maison-belle-salon', 'Rubí Chen', 'Colorista', 'Color vivo y natural, brillo y matices.', '#5AC8FA', '{3,4,5,6}', '11:00', '20:00', '15:00', '15:30', '{"Balayage","Retoque de raíz","Tratamiento reparador","Brushing"}'),
  ('northside-family-clinic', 'Dra. Paula Sánchez', 'Médica de familia', 'Médica de familia certificada, con enfoque en prevención.', '#0071E3', '{1,2,3,4}', '08:00', '16:00', '12:00', '13:00', null),
  ('northside-family-clinic', 'Dr. Samuel Bravo', 'Médico de familia', 'Medicina deportiva y control de enfermedades crónicas.', '#34C759', '{1,2,3,4,5}', '08:00', '17:00', '12:00', '13:00', null),
  ('northside-family-clinic', 'Laura Kim', 'Enfermera especialista', 'Consultas por enfermedad el mismo día y vacunación.', '#FF9F0A', '{1,2,3,4,5}', '08:00', '15:00', '11:30', '12:00', '{"Consulta por enfermedad","Vacunación","Consulta de seguimiento"}'),
  ('brightline-dental', 'Dr. Daniel Ortega', 'Cirujano dentista', 'Odontología general y estética. Especialista certificado en ortodoncia invisible.', '#0071E3', '{1,2,3,4,5}', '08:00', '17:00', '12:00', '13:00', null),
  ('brightline-dental', 'Mónica Torres', 'Higienista dental', 'Limpiezas suaves y educación al paciente.', '#30B0C7', '{1,2,3,4}', '08:00', '16:00', '12:00', '12:45', '{"Limpieza y revisión","Blanqueamiento dental"}'),
  ('clearwater-therapy', 'Ana Lucía Torres', 'Psicóloga clínica', 'Ansiedad, cambios vitales y terapia basada en mindfulness.', '#5856D6', '{1,2,3,4}', '10:00', '19:00', '14:00', '15:00', null),
  ('clearwater-therapy', 'Dr. Aarón Feldman', 'Psicólogo clínico', 'Terapia cognitivo-conductual y de pareja con el método Gottman.', '#34C759', '{1,2,3,4,5}', '09:00', '17:00', '12:00', '13:00', null),
  ('lotus-nail-spa', 'Mai Nguyen', 'Dueña y artista de uñas', 'Artista de uñas obsesionada con el detalle y formadora.', '#FF2D55', '{1,2,3,4,5,6}', '10:00', '19:00', '14:00', '14:30', '{"Manicura clásica","Manicura en gel","Pedicura spa"}'),
  ('lotus-nail-spa', 'Linh Tran', 'Técnica de uñas', 'Extensiones de gel y pedicuras spa.', '#FF9F0A', '{0,2,3,4,5,6}', '11:00', '17:00', null, null, '{"Manicura clásica","Manicura en gel","Pedicura spa"}'),
  ('lotus-nail-spa', 'Graciela Ocampo', 'Masajista certificada', 'Masaje sueco y de tejido profundo, faciales.', '#34C759', '{1,3,4,5,6}', '10:00', '19:00', '13:30', '14:15', '{"Masaje sueco (60 min)","Facial hidratante"}'),
  ('forge-strength', 'Jordan Reyes', 'Entrenador principal', 'Preparador de fuerza y acondicionamiento para atletas y profesionales ocupados.', '#FF3B30', '{1,2,3,4,5}', '06:00', '14:00', '10:00', '10:30', null),
  ('forge-strength', 'Karla Bravo', 'Entrenadora y nutricionista', 'Entrenamiento de fuerza y nutrición sostenible.', '#34C759', '{1,2,3,4,6}', '12:00', '20:00', '16:00', '16:30', null),
  ('precision-auto-works', 'Víctor Álvarez', 'Técnico maestro', 'Técnico maestro certificado. Diagnóstico y conducción.', '#0071E3', '{1,2,3,4,5}', '07:30', '16:30', '12:00', '12:45', '{"Diagnóstico de motor","Revisión de frenos","Cambio de aceite y filtro"}'),
  ('precision-auto-works', 'Samuel Peña', 'Técnico', 'Mantenimiento y frenos.', '#FF9F0A', '{1,2,3,4,5,6}', '07:30', '16:30', '12:00', '12:30', '{"Cambio de aceite y filtro","Revisión de frenos"}'),
  ('precision-auto-works', 'Nico Ruiz', 'Especialista en detallado', 'Corrección de pintura y detallado completo.', '#34C759', '{2,3,4,5,6}', '08:00', '17:00', null, null, '{"Detallado completo"}'),
  ('studio-lumen', 'Marco Beltrán', 'Fotógrafo', 'Fotógrafo de retratos y perfiles profesionales.', '#0071E3', '{2,4,6}', '10:00', '18:00', '13:00', '14:00', null),
  ('studio-lumen', 'Ava Lindqvist', 'Fotógrafa principal', 'Retratos editoriales y fotos corporativas.', '#AF52DE', '{2,3,4,5,6}', '10:00', '18:00', '13:00', '13:30', null),
  ('meridian-advisory', 'Elena Prieto', 'Planificadora financiera', 'Asesora independiente para profesionales y familias.', '#0071E3', '{1,2,3,4}', '09:00', '17:00', '12:00', '13:00', null),
  ('glow-brow-bar', 'Sofía Martín', 'Artista de cejas', 'Cejas y pestañas.', '#FF2D55', '{1,2,3,4,5}', '10:00', '18:00', '13:00', '13:30', null);

insert into public.employees (business_id, full_name, title, bio, color, sort_order)
select b.id, se.name, se.title, se.bio, se.color, row_number() over (partition by b.id order by se.name)
from seed_employee se join public.businesses b on b.slug = se.slug;

insert into public.employee_schedules (business_id, employee_id, weekday, start_time, end_time, break_start, break_end)
select e.business_id, e.id, d, se.st, se.en, se.bs, se.be
from seed_employee se
join public.businesses b on b.slug = se.slug
join public.employees e on e.business_id = b.id and e.full_name = se.name
cross join unnest(se.days) d;

insert into public.employee_services (business_id, employee_id, service_id)
select e.business_id, e.id, s.id
from seed_employee se
join public.businesses b on b.slug = se.slug
join public.employees e on e.business_id = b.id and e.full_name = se.name
join public.services s on s.business_id = b.id
where se.services is null or s.name = any (se.services);

-- -----------------------------------------------------------------------------
-- Holidays and time off
-- -----------------------------------------------------------------------------
insert into public.schedule_exceptions (business_id, employee_id, kind, starts_at, ends_at, reason)
select b.id, null, 'holiday',
       (d::date)::timestamp at time zone b.timezone,
       (d::date + 1)::timestamp at time zone b.timezone,
       case when to_char(d, 'MM-DD') = '12-25' then 'Navidad' else 'Año Nuevo' end
from public.businesses b
cross join (values (make_date(extract(year from now())::int, 12, 25)),
                   (make_date(extract(year from now())::int + 1, 1, 1)),
                   (make_date(extract(year from now())::int, 1, 1))) h(d);

-- A week of vacation for one employee per business, starting in ~10 days.
insert into public.schedule_exceptions (business_id, employee_id, kind, starts_at, ends_at, reason)
select e.business_id, e.id, 'time_off',
       ((now() at time zone b.timezone)::date + 10)::timestamp at time zone b.timezone,
       ((now() at time zone b.timezone)::date + 15)::timestamp at time zone b.timezone,
       'Vacaciones'
from public.employees e
join public.businesses b on b.id = e.business_id
where e.sort_order = 2;

-- -----------------------------------------------------------------------------
-- Customers: each business gets a slice of platform customers + walk-ins.
-- -----------------------------------------------------------------------------
insert into public.customers (business_id, user_id, full_name, email, phone, created_at, notes)
select b.id, p.id, p.full_name, p.email, p.phone, b.created_at + (random() * (now() - b.created_at)),
       case when random() < 0.15 then (array[
         'Prefiere citas tranquilas.', 'Alérgico al látex.', 'Suele llegar 5 minutos tarde.',
         'Le gusta reservar con el mismo profesional.', 'Viene recomendado por un amigo.', 'Prefiere recordatorios por mensaje.'])[1 + floor(random() * 6)::int]
       else '' end
from public.businesses b
cross join public.profiles p
where p.role = 'customer' and p.email like '%@example.com' and random() < 0.45;

insert into public.customers (business_id, user_id, full_name, email, phone, created_at)
select b.id, p.id, p.full_name, p.email, p.phone, now() - interval '150 days'
from public.businesses b
cross join public.profiles p
where p.email = 'customer@tempo.app'
  and b.slug in ('atelier-barber-co', 'lotus-nail-spa', 'brightline-dental', 'forge-strength', 'studio-lumen');

insert into public.customers (business_id, full_name, email, phone, created_at)
select b.id, n.name, lower(translate(replace(n.name, ' ', '.'), 'áéíóúñ', 'aeioun')) || '@mail.com', '+52 55 5555 01' || lpad(n.i::text, 2, '0'),
       b.created_at + (random() * (now() - b.created_at))
from public.businesses b
cross join (select i, (array['Carlos Navarro','Patricia Luna','Raúl Bravo','Sara León','Tania Quiroga',
                             'Miguel Blanco','Jesús Cortés','Dora Paredes','Cecilia Lima','Álvaro Soto'])[i] as name
            from generate_series(1, 10) i) n
where random() < 0.6;

-- -----------------------------------------------------------------------------
-- Appointments: walk each employee's real working day and fill it with a
-- realistic mix of services. Triggers are disabled so seeding does not create
-- thousands of notifications; status history is written explicitly below.
-- -----------------------------------------------------------------------------
alter table public.appointments disable trigger appointments_after_insert;

do $$
declare
  r_emp      record;
  v_day      date;
  v_today    date;
  v_cursor   timestamp;
  v_end      timestamp;
  v_service  public.services;
  v_customer uuid;
  v_status   public.appointment_status;
  v_start    timestamptz;
  v_dow      smallint;
  v_open     time;
  v_close    time;
  v_roll     double precision;
  v_jamie    uuid;
begin
  for r_emp in
    select e.id, e.business_id, b.timezone, b.currency, b.status as bstatus
    from public.employees e join public.businesses b on b.id = e.business_id
    where b.status in ('active', 'suspended')
  loop
    v_today := (now() at time zone r_emp.timezone)::date;
    for v_day in select generate_series(v_today - 75, v_today + 21, interval '1 day')::date loop
      if r_emp.bstatus = 'suspended' and v_day > v_today then
        continue;
      end if;
      v_dow := extract(dow from v_day);
      select greatest(s.start_time, h.opens_at), least(s.end_time, h.closes_at)
        into v_open, v_close
      from public.employee_schedules s
      join public.business_hours h on h.business_id = s.business_id and h.weekday = s.weekday
      where s.employee_id = r_emp.id and s.weekday = v_dow;
      if v_open is null or v_open >= v_close then
        continue;
      end if;

      v_cursor := v_day + v_open;
      v_end := v_day + v_close;
      while v_cursor < v_end loop
        -- leave some gaps; future days are booked more sparsely
        v_roll := random();
        if v_roll < (case when v_day > v_today then 0.55 else 0.3 end) then
          v_cursor := v_cursor + (array[interval '15 minutes', interval '30 minutes', interval '45 minutes', interval '60 minutes'])[1 + floor(random() * 4)::int];
          continue;
        end if;

        select s.* into v_service
        from public.services s
        join public.employee_services es on es.service_id = s.id and es.employee_id = r_emp.id
        order by random() limit 1;
        exit when v_service.id is null;

        if v_cursor + make_interval(mins => v_service.duration_minutes) > v_end then
          exit;
        end if;
        -- skip the break
        if exists (select 1 from public.employee_schedules s
                   where s.employee_id = r_emp.id and s.weekday = v_dow and s.break_start is not null
                     and v_cursor < v_day + s.break_end
                     and v_cursor + make_interval(mins => v_service.duration_minutes) > v_day + s.break_start) then
          select v_day + s.break_end into v_cursor from public.employee_schedules s
          where s.employee_id = r_emp.id and s.weekday = v_dow;
          continue;
        end if;

        v_start := v_cursor at time zone r_emp.timezone;

        -- holidays / time off
        if exists (select 1 from public.schedule_exceptions x
                   where x.business_id = r_emp.business_id and (x.employee_id is null or x.employee_id = r_emp.id)
                     and tstzrange(x.starts_at, x.ends_at) @> v_start) then
          exit;
        end if;

        select c.id into v_customer from public.customers c
        where c.business_id = r_emp.business_id
          and c.user_id is distinct from (select id from public.profiles where email = 'customer@tempo.app')
        order by random() limit 1;

        v_roll := random();
        if v_start + make_interval(mins => v_service.duration_minutes) < now() then
          v_status := case when v_roll < 0.82 then 'completed' when v_roll < 0.89 then 'no_show' else 'cancelled' end;
        else
          v_status := case when v_roll < 0.78 then 'confirmed' when v_roll < 0.95 then 'pending' else 'cancelled' end;
        end if;

        insert into public.appointments (business_id, service_id, employee_id, customer_id, starts_at, ends_at, blocked_until,
                                         status, service_name, price_cents, currency, created_at, cancellation_reason)
        values (r_emp.business_id, v_service.id, r_emp.id, v_customer, v_start,
                v_start + make_interval(mins => v_service.duration_minutes),
                v_start + make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes),
                v_status, v_service.name, v_service.price_cents, r_emp.currency,
                least(now(), v_start - (random() * interval '14 days')),
                case when v_status = 'cancelled' then (array['Conflicto de horario', 'Me siento mal', 'De viaje', null])[1 + floor(random() * 4)::int] end)
        on conflict do nothing;

        v_cursor := v_cursor + make_interval(mins => v_service.duration_minutes + v_service.buffer_minutes);
      end loop;
    end loop;
  end loop;

  -- Make sure the demo customer has a clear history and upcoming bookings.
  select id into v_jamie from public.profiles where email = 'customer@tempo.app';
  update public.appointments a
     set customer_id = c.id
    from public.customers c
   where c.user_id = v_jamie and c.business_id = a.business_id
     and a.id in (
       select distinct on (a2.business_id, a2.status, (a2.starts_at > now())) a2.id
       from public.appointments a2
       join public.customers c2 on c2.business_id = a2.business_id and c2.user_id = v_jamie
       where a2.status in ('completed', 'confirmed', 'cancelled', 'pending')
         and a2.starts_at between now() - interval '70 days' and now() + interval '20 days'
       order by a2.business_id, a2.status, (a2.starts_at > now()), random()
     );
end $$;

alter table public.appointments enable trigger appointments_after_insert;

-- Status history for seeded appointments.
insert into public.appointment_status_history (appointment_id, business_id, from_status, to_status, note, created_at)
select a.id, a.business_id, null, case when a.status = 'pending' then 'pending'::public.appointment_status
                                       else 'confirmed'::public.appointment_status end,
       'Cita creada', a.created_at
from public.appointments a;

insert into public.appointment_status_history (appointment_id, business_id, from_status, to_status, note, created_at)
select a.id, a.business_id, 'confirmed', a.status, a.cancellation_reason,
       case when a.status = 'cancelled' then a.created_at + (a.starts_at - a.created_at) / 2 else a.ends_at end
from public.appointments a
where a.status in ('completed', 'no_show', 'cancelled');

-- A few unread notifications for the demo accounts.
insert into public.notifications (user_id, business_id, type, title, body, link, created_at)
select m.user_id, a.business_id, 'appointment.created', 'Nueva reserva: ' || a.service_name,
       c.full_name || ' reservó ' || a.service_name || ' para el ' || public.fecha_es(a.starts_at, b.timezone) || '.',
       '/dashboard/appointments?id=' || a.id, now() - (n * interval '3 hours')
from (select a.*, row_number() over (partition by a.business_id order by a.starts_at) as n
      from public.appointments a where a.starts_at > now() and a.status in ('pending', 'confirmed')) a
join public.businesses b on b.id = a.business_id
join public.customers c on c.id = a.customer_id
join public.business_members m on m.business_id = a.business_id
where a.n <= 3;

insert into public.notifications (user_id, business_id, type, title, body, link, created_at)
select c.user_id, a.business_id, 'appointment.confirmed', 'Cita confirmada',
       a.service_name || ' en ' || b.name || ' — ' || public.fecha_es(a.starts_at, b.timezone) || '.',
       '/account/appointments', now() - interval '1 day'
from public.appointments a
join public.customers c on c.id = a.customer_id
join public.businesses b on b.id = a.business_id
join public.profiles p on p.id = c.user_id
where p.email = 'customer@tempo.app' and a.status = 'confirmed' and a.starts_at > now();

insert into public.notifications (user_id, type, title, body, link)
select p.id, 'business.pending', 'Negocio pendiente de aprobación', 'Meridian Asesores se registró y está esperando revisión.', '/admin/businesses?status=pending'
from public.profiles p where p.role = 'admin';

-- Audit triggers stamp seeded rows with the time the seed ran. Align them with
-- the backdated records they describe so the admin activity feed reads naturally.
update public.audit_log l set created_at = p.created_at
from public.profiles p
where l.target_type = 'user' and l.target_id = p.id and l.action in ('user.signed_up', 'user.role_changed');

update public.audit_log l set created_at = b.created_at
from public.businesses b
where l.target_type = 'business' and l.target_id = b.id and l.action = 'business.created';

update public.audit_log set created_at = (select min(created_at) - interval '14 days' from public.businesses)
where action in ('category.insert', 'settings.updated');

-- About half of the demo bookings are flexible, so staff can move them.
update public.appointments set is_flexible = true where random() < 0.5;

-- Brand colours, WhatsApp and Instagram for the demo businesses.
update public.businesses b set brand_color = v.color, whatsapp = coalesce(b.phone, v.wa), instagram = v.ig
from (values
  ('atelier-barber-co', '#3a3a3c', null, 'atelierbarber.mx'),
  ('studio-lumen',      '#b4471f', null, 'estudiolumen'),
  ('glow-brow-bar',     '#c2255c', null, 'glowbrowbar'),
  ('forge-strength',    '#c92a2a', null, 'forge.entrena'),
  ('maison-belle-salon','#7e3fbf', null, 'maisonbelle'),
  ('lotus-nail-spa',    '#0b7a5a', null, 'lotusnailspa'),
  ('brightline-dental', '#0b7285', null, null),
  ('clearwater-therapy','#2b7a3d', null, null)
) as v(slug, color, wa, ig)
where b.slug = v.slug;

-- Reviews for some completed demo appointments.
insert into public.reviews (business_id, appointment_id, author_name, service_name, rating, comment, created_at)
select a.business_id, a.id,
       split_part(c.full_name, ' ', 1) || coalesce(' ' || nullif(left(split_part(c.full_name, ' ', 2), 1), '') || '.', ''),
       a.service_name,
       (array[5, 5, 5, 4, 5, 4, 5, 3, 5, 4])[1 + (row_number() over (order by a.starts_at) % 10)::int],
       (array['Súper puntuales y muy amables. Repetiré seguro.', '', 'El mejor servicio que he probado en la zona.',
              'Todo bien, aunque tuve que esperar unos minutos.', 'Reservar fue facilísimo y me llegó el recordatorio.', '',
              'Muy profesionales, el lugar impecable.', 'Correcto, pero algo caro para lo que es.', '¡Me encantó el resultado!', ''])
         [1 + (row_number() over (order by a.starts_at desc) % 10)::int],
       a.ends_at + interval '3 hours'
from public.appointments a
join public.customers c on c.id = a.customer_id
where a.status = 'completed' and a.starts_at > now() - interval '60 days' and random() < 0.12
on conflict (appointment_id) do nothing;

-- Demo data must not trigger emails or reminders.
delete from public.email_events;
update public.appointments set reminder_sent_at = now() where starts_at > now();
