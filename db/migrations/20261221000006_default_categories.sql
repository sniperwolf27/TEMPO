-- =============================================================================
-- Migration 6: default business categories, so a fresh installation can take
-- its first business right away. Admins can rename, hide or add more later.
-- =============================================================================
insert into public.business_categories (slug, name, description, icon, sort_order) values
  ('barbershop',   'Barberías',               'Cortes, degradados, afeitado y cuidado de barba.',  'scissors',    1),
  ('beauty-salon', 'Salones de belleza',      'Peinado, color y tratamientos capilares.',          'sparkles',    2),
  ('medical',      'Medicina',                'Medicina general, chequeos y consultas.',           'stethoscope', 3),
  ('dental',       'Odontología',             'Limpiezas, revisiones y estética dental.',          'smile',       4),
  ('therapy',      'Terapia y bienestar',     'Psicología, orientación y sesiones de terapia.',    'brain',       5),
  ('nails-spa',    'Uñas y spa',              'Manicura, pedicura, masajes y faciales.',           'flower-2',    6),
  ('fitness',      'Fitness y entrenamiento', 'Entrenamiento personal y asesoría.',                'dumbbell',    7),
  ('automotive',   'Automotriz',              'Mantenimiento, diagnóstico y detallado.',           'car',         8),
  ('photography',  'Fotografía',              'Sesiones de retrato, producto y eventos.',          'camera',      9),
  ('consulting',   'Consultoría',             'Asesoría empresarial, financiera y profesional.',   'briefcase',  10)
on conflict (slug) do nothing;
