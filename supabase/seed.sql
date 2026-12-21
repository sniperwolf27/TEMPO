-- =============================================================================
-- Development seed data. Runs after migrations on `supabase db reset`.
--
-- Demo accounts (password for every seeded account: Password123!)
--   admin@tempo.app     Platform administrator
--   owner@tempo.app     Owns "Atelier Barber Co." and "Studio Lumen Photography"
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
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change, phone_change_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('Password123!', extensions.gen_salt('bf', 6)), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', p_name, 'account_type', p_type, 'phone', p_phone),
    now() - (random() * interval '120 days'), now(),
    '', '', '', '', '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
          jsonb_build_object('sub', v_id::text, 'email', p_email, 'email_verified', true),
          now(), now(), now());
  update public.profiles
     set created_at = (select created_at from auth.users where id = v_id)
   where id = v_id;
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Categories
-- -----------------------------------------------------------------------------
insert into public.business_categories (slug, name, description, icon, sort_order) values
  ('barbershop',   'Barbershops',        'Cuts, fades, shaves and beard care.',            'scissors',    1),
  ('beauty-salon', 'Beauty Salons',      'Hair styling, color and treatments.',            'sparkles',    2),
  ('medical',      'Medical',            'Primary care, check-ups and consultations.',     'stethoscope', 3),
  ('dental',       'Dental',             'Cleanings, check-ups and cosmetic dentistry.',   'smile',       4),
  ('therapy',      'Therapy & Wellness', 'Psychology, counseling and therapy sessions.',   'brain',       5),
  ('nails-spa',    'Nails & Spa',        'Manicures, pedicures, massages and facials.',    'flower-2',    6),
  ('fitness',      'Fitness & Coaching', 'Personal training and coaching sessions.',       'dumbbell',    7),
  ('automotive',   'Automotive',         'Servicing, diagnostics and detailing.',          'car',         8),
  ('photography',  'Photography',        'Portrait, product and event photo sessions.',    'camera',      9),
  ('consulting',   'Consulting',         'Business, financial and career advice.',         'briefcase',  10);

-- -----------------------------------------------------------------------------
-- People
-- -----------------------------------------------------------------------------
do $$
declare
  v_admin uuid;
begin
  v_admin := pg_temp.seed_user('admin@tempo.app', 'Alex Morgan', 'customer', '+1 415 555 0100');
  update public.profiles set role = 'admin', timezone = 'America/New_York' where id = v_admin;
end $$;

select pg_temp.seed_user('owner@tempo.app',            'Marcus Bell',      'business', '+1 212 555 0142');
select pg_temp.seed_user('camille.laurent@example.com','Camille Laurent',  'business', '+1 310 555 0177');
select pg_temp.seed_user('priya.shah@example.com',     'Dr. Priya Shah',   'business', '+1 312 555 0190');
select pg_temp.seed_user('daniel.okafor@example.com',  'Dr. Daniel Okafor','business', '+1 512 555 0123');
select pg_temp.seed_user('hannah.lee@example.com',     'Hannah Lee',       'business', '+1 206 555 0165');
select pg_temp.seed_user('mai.nguyen@example.com',     'Mai Nguyen',       'business', '+1 305 555 0111');
select pg_temp.seed_user('jordan.reyes@example.com',   'Jordan Reyes',     'business', '+1 303 555 0134');
select pg_temp.seed_user('victor.alvarez@example.com', 'Victor Alvarez',   'business', '+1 602 555 0158');
select pg_temp.seed_user('eleanor.price@example.com',  'Eleanor Price',    'business', '+1 617 555 0102');
select pg_temp.seed_user('sofia.martin@example.com',   'Sofia Martin',     'business', '+1 646 555 0119');

select pg_temp.seed_user('customer@tempo.app', 'Jamie Rivera', 'customer', '+1 917 555 0148');

do $$
declare
  v_first text[] := array['Olivia','Liam','Emma','Noah','Ava','Ethan','Sophia','Mason','Isabella','Lucas',
                          'Mia','Logan','Amelia','James','Harper','Benjamin','Evelyn','Elijah','Abigail','Henry',
                          'Ella','Sebastian','Scarlett','Jack','Grace','Owen','Chloe','Leo','Zoe','Ryan',
                          'Nora','Caleb','Lily','Isaac','Aria','Nathan','Layla','Adrian','Riley','Julian'];
  v_last  text[] := array['Carter','Nguyen','Patel','Kim','Johnson','Garcia','Brooks','Chen','Walker','Hughes',
                          'Foster','Diaz','Ward','Bennett','Russell','Ortiz','Hayes','Coleman','Price','Myers',
                          'Ford','Sanders','Wood','Barnes','Ross','Henderson','Powell','Long','Fisher','Ellis',
                          'Graham','Stone','Wallace','Hunt','Black','Knight','Palmer','Mills','Webb','Shaw'];
  i int;
begin
  for i in 1..40 loop
    perform pg_temp.seed_user(
      lower(v_first[i]) || '.' || lower(v_last[i]) || '@example.com',
      v_first[i] || ' ' || v_last[i], 'customer',
      '+1 ' || (200 + floor(random() * 700))::int || ' 555 0' || lpad((100 + i)::text, 3, '0'));
  end loop;
end $$;

update public.profiles set timezone = 'America/New_York' where email in ('customer@tempo.app', 'owner@tempo.app');

-- -----------------------------------------------------------------------------
-- Businesses
-- -----------------------------------------------------------------------------
create temporary table seed_business (
  slug text, owner_email text, category text, name text, tagline text, description text,
  address text, city text, region text, postal text, tz text, status public.business_status,
  phone text, email text, website text, hours jsonb, auto_confirm boolean
);

insert into seed_business values
('atelier-barber-co', 'owner@tempo.app', 'barbershop', 'Atelier Barber Co.',
 'Precision cuts and hot towel shaves in the West Village.',
 'A neighborhood barbershop built on craft. Every cut starts with a consultation and finishes with a hot towel and a straight-razor neck shave. Walk out looking like the best version of yourself.',
 '214 Bleecker Street', 'New York', 'NY', '10012', 'America/New_York', 'active',
 '+1 212 555 0142', 'hello@atelierbarber.co', 'https://atelierbarber.co',
 '[[1,"09:00","19:00"],[2,"09:00","19:00"],[3,"09:00","19:00"],[4,"09:00","20:00"],[5,"09:00","20:00"],[6,"10:00","17:00"]]', true),
('maison-belle-salon', 'camille.laurent@example.com', 'beauty-salon', 'Maison Belle Salon',
 'Color, cuts and styling with a Parisian touch.',
 'Maison Belle is a full-service hair studio specialising in lived-in color, balayage and precision cutting. Our stylists trained in Paris and London and use only clean, low-tox products.',
 '8421 Melrose Avenue', 'Los Angeles', 'CA', '90069', 'America/Los_Angeles', 'active',
 '+1 310 555 0177', 'bonjour@maisonbelle.com', 'https://maisonbelle.com',
 '[[2,"10:00","19:00"],[3,"10:00","19:00"],[4,"10:00","20:00"],[5,"10:00","20:00"],[6,"09:00","18:00"]]', false),
('northside-family-clinic', 'priya.shah@example.com', 'medical', 'Northside Family Clinic',
 'Unhurried primary care for the whole family.',
 'Board-certified family physicians offering annual physicals, sick visits, vaccinations and chronic care management. Same-week appointments available.',
 '1550 N Clark Street', 'Chicago', 'IL', '60610', 'America/Chicago', 'active',
 '+1 312 555 0190', 'frontdesk@northsideclinic.org', 'https://northsideclinic.org',
 '[[1,"08:00","17:00"],[2,"08:00","17:00"],[3,"08:00","17:00"],[4,"08:00","17:00"],[5,"08:00","15:00"]]', false),
('brightline-dental', 'daniel.okafor@example.com', 'dental', 'Brightline Dental',
 'Gentle, modern dentistry in South Austin.',
 'From routine cleanings to Invisalign and whitening, Brightline combines the latest technology with a calm, judgment-free experience.',
 '2200 S Lamar Blvd', 'Austin', 'TX', '78704', 'America/Chicago', 'active',
 '+1 512 555 0123', 'smile@brightlinedental.com', 'https://brightlinedental.com',
 '[[1,"08:00","17:00"],[2,"08:00","17:00"],[3,"08:00","17:00"],[4,"08:00","17:00"],[5,"08:00","14:00"]]', true),
('clearwater-therapy', 'hannah.lee@example.com', 'therapy', 'Clearwater Therapy',
 'Licensed therapists for individuals and couples.',
 'Evidence-based therapy for anxiety, depression, life transitions and relationships. In-person sessions in Capitol Hill with evening availability.',
 '1415 10th Avenue', 'Seattle', 'WA', '98122', 'America/Los_Angeles', 'active',
 '+1 206 555 0165', 'care@clearwatertherapy.com', 'https://clearwatertherapy.com',
 '[[1,"09:00","20:00"],[2,"09:00","20:00"],[3,"09:00","20:00"],[4,"09:00","20:00"],[5,"09:00","16:00"]]', false),
('lotus-nail-spa', 'mai.nguyen@example.com', 'nails-spa', 'Lotus Nail & Spa',
 'Manicures, pedicures and massage in a calm space.',
 'Hospital-grade sterilisation, non-toxic polishes and a menu of treatments designed to help you slow down. Gift cards available.',
 '901 Lincoln Road', 'Miami Beach', 'FL', '33139', 'America/New_York', 'active',
 '+1 305 555 0111', 'relax@lotusnailspa.com', 'https://lotusnailspa.com',
 '[[0,"11:00","17:00"],[1,"10:00","19:00"],[2,"10:00","19:00"],[3,"10:00","19:00"],[4,"10:00","20:00"],[5,"10:00","20:00"],[6,"09:00","19:00"]]', true),
('forge-strength', 'jordan.reyes@example.com', 'fitness', 'Forge Strength Coaching',
 'One-on-one strength and conditioning.',
 'Private coaching for strength, mobility and performance. Every program starts with an assessment and is tailored to your goals.',
 '3300 Brighton Blvd', 'Denver', 'CO', '80216', 'America/Denver', 'active',
 '+1 303 555 0134', 'train@forgestrength.co', 'https://forgestrength.co',
 '[[1,"06:00","20:00"],[2,"06:00","20:00"],[3,"06:00","20:00"],[4,"06:00","20:00"],[5,"06:00","18:00"],[6,"08:00","12:00"]]', true),
('precision-auto-works', 'victor.alvarez@example.com', 'automotive', 'Precision Auto Works',
 'Honest service and diagnostics since 2009.',
 'ASE-certified technicians for maintenance, brakes, diagnostics and detailing. Book a bay and we will have you back on the road the same day.',
 '4120 E Indian School Rd', 'Phoenix', 'AZ', '85018', 'America/Phoenix', 'active',
 '+1 602 555 0158', 'service@precisionautoworks.com', 'https://precisionautoworks.com',
 '[[1,"07:30","17:30"],[2,"07:30","17:30"],[3,"07:30","17:30"],[4,"07:30","17:30"],[5,"07:30","17:30"],[6,"08:00","13:00"]]', true),
('studio-lumen', 'owner@tempo.app', 'photography', 'Studio Lumen Photography',
 'Portraits and headshots in natural light.',
 'A daylight studio in Brooklyn for professional headshots, portraits and small product shoots. Hair and makeup available on request.',
 '68 Jay Street', 'Brooklyn', 'NY', '11201', 'America/New_York', 'active',
 '+1 718 555 0181', 'studio@lumen.photo', 'https://lumen.photo',
 '[[2,"10:00","18:00"],[3,"10:00","18:00"],[4,"10:00","18:00"],[5,"10:00","18:00"],[6,"10:00","16:00"]]', false),
('meridian-advisory', 'eleanor.price@example.com', 'consulting', 'Meridian Advisory',
 'Independent financial planning and career strategy.',
 'Fee-only advisors helping professionals plan their finances and careers with clarity.',
 '100 Federal Street', 'Boston', 'MA', '02110', 'America/New_York', 'pending',
 '+1 617 555 0102', 'hello@meridianadvisory.com', 'https://meridianadvisory.com',
 '[[1,"09:00","17:00"],[2,"09:00","17:00"],[3,"09:00","17:00"],[4,"09:00","17:00"]]', false),
('glow-brow-bar', 'sofia.martin@example.com', 'beauty-salon', 'Glow Brow Bar',
 'Brows, lashes and quick touch-ups.',
 'Express brow shaping, tinting and lash lifts.',
 '455 Fifth Avenue', 'New York', 'NY', '10016', 'America/New_York', 'suspended',
 '+1 646 555 0119', 'hi@glowbrowbar.com', null,
 '[[1,"10:00","18:00"],[2,"10:00","18:00"],[3,"10:00","18:00"],[4,"10:00","18:00"],[5,"10:00","18:00"]]', true);

insert into public.businesses (owner_id, slug, name, tagline, description, category_id, email, phone, website,
                               address_line, city, region, postal_code, country, timezone, currency, status, status_reason, created_at)
select p.id, sb.slug, sb.name, sb.tagline, sb.description, c.id, sb.email, sb.phone, sb.website,
       sb.address, sb.city, sb.region, sb.postal, 'United States', sb.tz, 'USD', sb.status,
       case when sb.status = 'suspended' then 'Suspended pending review of customer complaints.' end,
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
         when c.slug = 'therapy' then 'Sessions cancelled with less than 48 hours notice are charged in full. Please arrive five minutes early.'
         when c.slug in ('medical', 'dental') then 'Please bring your insurance card and arrive ten minutes early to complete paperwork.'
         when c.slug = 'automotive' then 'Drop-off appointments: please arrive at your booked time; we will text you when your vehicle is ready.'
         else 'Please arrive a few minutes early. Late arrivals may need to be shortened or rescheduled.'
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
select b.id, s.name, s.cat, s.descr, s.price * 100, s.dur, s.buf, s.ord
from (values
  ('atelier-barber-co', 'Signature Cut', 'Haircuts', 'Consultation, precision cut, wash and style, finished with a hot towel.', 55, 45, 5, 1),
  ('atelier-barber-co', 'Skin Fade', 'Haircuts', 'Seamless skin fade with scissor-cut top and razor line-up.', 60, 45, 5, 2),
  ('atelier-barber-co', 'Hot Towel Shave', 'Shaves', 'Traditional straight-razor shave with pre-shave oil and three hot towels.', 45, 30, 5, 3),
  ('atelier-barber-co', 'Beard Sculpt', 'Beard', 'Beard shaping, razor edges and conditioning oil.', 30, 20, 5, 4),
  ('atelier-barber-co', 'Cut & Shave', 'Packages', 'Signature cut plus a full hot towel shave.', 90, 75, 5, 5),
  ('atelier-barber-co', 'Kids Cut', 'Haircuts', 'For gentlemen under 12.', 35, 30, 5, 6),
  ('maison-belle-salon', 'Women''s Cut & Blow-dry', 'Cuts', 'Consultation, wash, precision cut and blow-dry.', 95, 60, 10, 1),
  ('maison-belle-salon', 'Balayage', 'Color', 'Hand-painted, lived-in color including toner and blow-dry.', 260, 180, 15, 2),
  ('maison-belle-salon', 'Root Touch-up', 'Color', 'Single-process color at the roots.', 110, 90, 10, 3),
  ('maison-belle-salon', 'Blowout', 'Styling', 'Wash and signature blowout.', 65, 45, 5, 4),
  ('maison-belle-salon', 'Bond Repair Treatment', 'Treatments', 'Intensive bond-building treatment for damaged hair.', 75, 30, 5, 5),
  ('northside-family-clinic', 'Annual Physical', 'Preventive', 'Comprehensive yearly exam with lab orders and screening review.', 180, 45, 15, 1),
  ('northside-family-clinic', 'Sick Visit', 'Acute care', 'Evaluation and treatment for new symptoms or illness.', 120, 20, 10, 2),
  ('northside-family-clinic', 'Follow-up Consultation', 'Chronic care', 'Review results, adjust medications and plan next steps.', 95, 20, 10, 3),
  ('northside-family-clinic', 'Vaccination', 'Preventive', 'Flu, COVID-19, Tdap and travel vaccines.', 40, 15, 5, 4),
  ('brightline-dental', 'Cleaning & Exam', 'Preventive', 'Professional cleaning, polish, exam and x-rays as needed.', 150, 60, 15, 1),
  ('brightline-dental', 'Teeth Whitening', 'Cosmetic', 'In-office whitening — up to eight shades brighter.', 450, 90, 15, 2),
  ('brightline-dental', 'Filling', 'Restorative', 'Tooth-colored composite filling.', 220, 45, 15, 3),
  ('brightline-dental', 'Invisalign Consultation', 'Orthodontics', '3D scan and treatment plan review.', 0, 30, 10, 4),
  ('clearwater-therapy', 'Individual Therapy (50 min)', 'Individual', 'One-on-one session with a licensed therapist.', 160, 50, 10, 1),
  ('clearwater-therapy', 'Couples Therapy (80 min)', 'Couples', 'Extended session for couples using the Gottman method.', 230, 80, 10, 2),
  ('clearwater-therapy', 'Initial Consultation', 'Individual', 'A 30-minute conversation to see if we are a good fit.', 0, 30, 0, 3),
  ('lotus-nail-spa', 'Classic Manicure', 'Nails', 'Shape, cuticle care, massage and polish.', 30, 30, 5, 1),
  ('lotus-nail-spa', 'Gel Manicure', 'Nails', 'Long-lasting gel polish with cuticle care.', 45, 45, 5, 2),
  ('lotus-nail-spa', 'Spa Pedicure', 'Nails', 'Soak, exfoliation, mask, massage and polish.', 55, 50, 10, 3),
  ('lotus-nail-spa', 'Swedish Massage (60 min)', 'Massage', 'Relaxing full-body massage.', 110, 60, 15, 4),
  ('lotus-nail-spa', 'Hydrating Facial', 'Skin', 'Deep cleanse, exfoliation and hydrating mask.', 95, 50, 10, 5),
  ('forge-strength', 'Personal Training (60 min)', 'Training', 'Coached strength session with programming.', 95, 60, 0, 1),
  ('forge-strength', 'Personal Training (30 min)', 'Training', 'Focused technique and conditioning session.', 55, 30, 0, 2),
  ('forge-strength', 'Movement Assessment', 'Assessment', 'Mobility, strength and goal assessment for new clients.', 75, 45, 15, 3),
  ('forge-strength', 'Nutrition Coaching', 'Coaching', 'Practical nutrition plan and habit coaching.', 80, 45, 0, 4),
  ('precision-auto-works', 'Oil & Filter Change', 'Maintenance', 'Full synthetic oil, filter and 21-point inspection.', 89, 45, 15, 1),
  ('precision-auto-works', 'Brake Inspection', 'Brakes', 'Pads, rotors, fluid and caliper inspection with quote.', 59, 60, 15, 2),
  ('precision-auto-works', 'Engine Diagnostics', 'Diagnostics', 'Computer diagnostics and technician road test.', 129, 90, 15, 3),
  ('precision-auto-works', 'Full Detail', 'Detailing', 'Interior and exterior detail with hand wax.', 249, 180, 30, 4),
  ('studio-lumen', 'Professional Headshot', 'Headshots', '30-minute session, two looks, three retouched images.', 225, 30, 30, 1),
  ('studio-lumen', 'Portrait Session', 'Portraits', 'One-hour natural light portrait session.', 350, 60, 30, 2),
  ('studio-lumen', 'Team Headshots (per hour)', 'Corporate', 'On-site style headshots for teams in our studio.', 600, 120, 30, 3),
  ('meridian-advisory', 'Financial Planning Session', 'Planning', 'Comprehensive review of goals, budget and investments.', 300, 90, 15, 1),
  ('meridian-advisory', 'Career Strategy Call', 'Career', 'Plan your next move with an experienced coach.', 150, 60, 0, 2),
  ('glow-brow-bar', 'Brow Shaping', 'Brows', 'Wax and tweeze shaping.', 28, 20, 5, 1),
  ('glow-brow-bar', 'Lash Lift & Tint', 'Lashes', 'Lift and tint for natural lashes.', 85, 60, 10, 2)
) as s(slug, name, cat, descr, price, dur, buf, ord)
join public.businesses b on b.slug = s.slug;

-- -----------------------------------------------------------------------------
-- Employees: (business slug, name, title, bio, color, weekdays, start, end, break start, break end)
-- -----------------------------------------------------------------------------
create temporary table seed_employee (
  slug text, name text, title text, bio text, color text, days int[], st time, en time, bs time, be time, services text[]
);

insert into seed_employee values
  ('atelier-barber-co', 'Marcus Bell', 'Master Barber & Owner', 'Fifteen years behind the chair. Specialist in classic scissor work and straight-razor shaves.', '#0071E3', '{2,3,4,5,6}', '09:00', '18:00', '13:00', '13:45', null),
  ('atelier-barber-co', 'Diego Santos', 'Senior Barber', 'Fades, tapers and textured crops. Known for impossibly clean line-ups.', '#34C759', '{1,2,3,4,5}', '10:00', '19:00', '14:00', '14:30', '{"Signature Cut","Skin Fade","Beard Sculpt","Kids Cut"}'),
  ('atelier-barber-co', 'Theo Walsh', 'Barber', 'Modern cuts and beard design. Great with first-timers and kids.', '#FF9F0A', '{1,3,4,5,6}', '09:00', '17:00', '12:30', '13:00', '{"Signature Cut","Skin Fade","Beard Sculpt","Kids Cut","Hot Towel Shave"}'),
  ('maison-belle-salon', 'Camille Laurent', 'Creative Director', 'Paris-trained colorist specialising in balayage and lived-in blondes.', '#AF52DE', '{2,3,4,5,6}', '10:00', '19:00', '14:00', '14:30', null),
  ('maison-belle-salon', 'Ines Moreau', 'Senior Stylist', 'Precision cuts and effortless styling.', '#FF2D55', '{2,3,4,5}', '10:00', '19:00', '13:00', '13:30', '{"Women''s Cut & Blow-dry","Blowout","Bond Repair Treatment"}'),
  ('maison-belle-salon', 'Ruby Chen', 'Colorist', 'Vivid and natural color, gloss and toning.', '#5AC8FA', '{3,4,5,6}', '11:00', '20:00', '15:00', '15:30', '{"Balayage","Root Touch-up","Bond Repair Treatment","Blowout"}'),
  ('northside-family-clinic', 'Dr. Priya Shah', 'MD, Family Medicine', 'Board-certified family physician with a focus on preventive care.', '#0071E3', '{1,2,3,4}', '08:00', '16:00', '12:00', '13:00', null),
  ('northside-family-clinic', 'Dr. Samuel Brooks', 'DO, Family Medicine', 'Sports medicine and chronic condition management.', '#34C759', '{1,2,3,4,5}', '08:00', '17:00', '12:00', '13:00', null),
  ('northside-family-clinic', 'Lauren Kim', 'Nurse Practitioner', 'Same-day sick visits and vaccinations.', '#FF9F0A', '{1,2,3,4,5}', '08:00', '15:00', '11:30', '12:00', '{"Sick Visit","Vaccination","Follow-up Consultation"}'),
  ('brightline-dental', 'Dr. Daniel Okafor', 'DDS', 'General and cosmetic dentistry. Certified Invisalign provider.', '#0071E3', '{1,2,3,4,5}', '08:00', '17:00', '12:00', '13:00', null),
  ('brightline-dental', 'Megan Torres', 'Dental Hygienist', 'Gentle cleanings and patient education.', '#30B0C7', '{1,2,3,4}', '08:00', '16:00', '12:00', '12:45', '{"Cleaning & Exam","Teeth Whitening"}'),
  ('clearwater-therapy', 'Hannah Lee', 'LMHC', 'Anxiety, life transitions and mindfulness-based therapy.', '#5856D6', '{1,2,3,4}', '10:00', '19:00', '14:00', '15:00', null),
  ('clearwater-therapy', 'Dr. Aaron Feld', 'PsyD, Clinical Psychologist', 'CBT and couples therapy using the Gottman method.', '#34C759', '{1,2,3,4,5}', '09:00', '17:00', '12:00', '13:00', null),
  ('lotus-nail-spa', 'Mai Nguyen', 'Owner & Nail Artist', 'Detail-obsessed nail artist and educator.', '#FF2D55', '{1,2,3,4,5,6}', '10:00', '19:00', '14:00', '14:30', '{"Classic Manicure","Gel Manicure","Spa Pedicure"}'),
  ('lotus-nail-spa', 'Linh Tran', 'Nail Technician', 'Gel extensions and spa pedicures.', '#FF9F0A', '{0,2,3,4,5,6}', '11:00', '17:00', null, null, '{"Classic Manicure","Gel Manicure","Spa Pedicure"}'),
  ('lotus-nail-spa', 'Grace Okoro', 'Licensed Massage Therapist', 'Swedish and deep tissue massage, facials.', '#34C759', '{1,3,4,5,6}', '10:00', '19:00', '13:30', '14:15', '{"Swedish Massage (60 min)","Hydrating Facial"}'),
  ('forge-strength', 'Jordan Reyes', 'Head Coach, CSCS', 'Strength and conditioning coach for athletes and busy professionals.', '#FF3B30', '{1,2,3,4,5}', '06:00', '14:00', '10:00', '10:30', null),
  ('forge-strength', 'Kayla Brooks', 'Coach & Nutritionist', 'Strength training and sustainable nutrition coaching.', '#34C759', '{1,2,3,4,6}', '12:00', '20:00', '16:00', '16:30', null),
  ('precision-auto-works', 'Victor Alvarez', 'Master Technician', 'ASE Master certified. Diagnostics and drivability.', '#0071E3', '{1,2,3,4,5}', '07:30', '16:30', '12:00', '12:45', '{"Engine Diagnostics","Brake Inspection","Oil & Filter Change"}'),
  ('precision-auto-works', 'Sam Patel', 'Technician', 'Maintenance and brakes.', '#FF9F0A', '{1,2,3,4,5,6}', '07:30', '16:30', '12:00', '12:30', '{"Oil & Filter Change","Brake Inspection"}'),
  ('precision-auto-works', 'Nico Russo', 'Detailing Specialist', 'Paint correction and full details.', '#34C759', '{2,3,4,5,6}', '08:00', '17:00', null, null, '{"Full Detail"}'),
  ('studio-lumen', 'Marcus Bell', 'Photographer', 'Portrait and headshot photographer.', '#0071E3', '{2,4,6}', '10:00', '18:00', '13:00', '14:00', null),
  ('studio-lumen', 'Ava Lindqvist', 'Lead Photographer', 'Editorial portraits and corporate headshots.', '#AF52DE', '{2,3,4,5,6}', '10:00', '18:00', '13:00', '13:30', null),
  ('meridian-advisory', 'Eleanor Price', 'CFP®', 'Fee-only planner for professionals and families.', '#0071E3', '{1,2,3,4}', '09:00', '17:00', '12:00', '13:00', null),
  ('glow-brow-bar', 'Sofia Martin', 'Brow Artist', 'Brows and lashes.', '#FF2D55', '{1,2,3,4,5}', '10:00', '18:00', '13:00', '13:30', null);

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
       case when to_char(d, 'MM-DD') = '12-25' then 'Christmas Day' else 'New Year''s Day' end
from public.businesses b
cross join (values (make_date(extract(year from now())::int, 12, 25)),
                   (make_date(extract(year from now())::int + 1, 1, 1)),
                   (make_date(extract(year from now())::int, 1, 1))) h(d);

-- A week of vacation for one employee per business, starting in ~10 days.
insert into public.schedule_exceptions (business_id, employee_id, kind, starts_at, ends_at, reason)
select e.business_id, e.id, 'time_off',
       ((now() at time zone b.timezone)::date + 10)::timestamp at time zone b.timezone,
       ((now() at time zone b.timezone)::date + 15)::timestamp at time zone b.timezone,
       'Vacation'
from public.employees e
join public.businesses b on b.id = e.business_id
where e.sort_order = 2;

-- -----------------------------------------------------------------------------
-- Customers: each business gets a slice of platform customers + walk-ins.
-- -----------------------------------------------------------------------------
insert into public.customers (business_id, user_id, full_name, email, phone, created_at, notes)
select b.id, p.id, p.full_name, p.email, p.phone, b.created_at + (random() * (now() - b.created_at)),
       case when random() < 0.15 then (array[
         'Prefers quiet appointments.', 'Allergic to latex.', 'Usually runs 5 minutes late.',
         'Likes to book the same professional.', 'Referred by a friend.', 'Prefers text reminders.'])[1 + floor(random() * 6)::int]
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
select b.id, n.name, lower(replace(n.name, ' ', '.')) || '@mail.com', '+1 555 01' || lpad(n.i::text, 2, '0'),
       b.created_at + (random() * (now() - b.created_at))
from public.businesses b
cross join (select i, (array['Chris Allen','Pat Morgan','Robin Taylor','Sam Lee','Taylor Quinn',
                             'Morgan Blake','Jesse Cruz','Drew Parker','Casey Lin','Avery Stone'])[i] as name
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
                case when v_status = 'cancelled' then (array['Schedule conflict', 'Feeling unwell', 'Travel', null])[1 + floor(random() * 4)::int] end)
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
       'Appointment created', a.created_at
from public.appointments a;

insert into public.appointment_status_history (appointment_id, business_id, from_status, to_status, note, created_at)
select a.id, a.business_id, 'confirmed', a.status, a.cancellation_reason,
       case when a.status = 'cancelled' then a.created_at + (a.starts_at - a.created_at) / 2 else a.ends_at end
from public.appointments a
where a.status in ('completed', 'no_show', 'cancelled');

-- A few unread notifications for the demo accounts.
insert into public.notifications (user_id, business_id, type, title, body, link, created_at)
select m.user_id, a.business_id, 'appointment.created', 'New booking: ' || a.service_name,
       c.full_name || ' booked ' || a.service_name || ' for ' ||
       to_char(a.starts_at at time zone b.timezone, 'Dy, Mon FMDD "at" FMHH12:MI AM') || '.',
       '/dashboard/appointments?id=' || a.id, now() - (n * interval '3 hours')
from (select a.*, row_number() over (partition by a.business_id order by a.starts_at) as n
      from public.appointments a where a.starts_at > now() and a.status in ('pending', 'confirmed')) a
join public.businesses b on b.id = a.business_id
join public.customers c on c.id = a.customer_id
join public.business_members m on m.business_id = a.business_id
where a.n <= 3;

insert into public.notifications (user_id, business_id, type, title, body, link, created_at)
select c.user_id, a.business_id, 'appointment.confirmed', 'Appointment confirmed',
       a.service_name || ' at ' || b.name || ' — ' ||
       to_char(a.starts_at at time zone b.timezone, 'Dy, Mon FMDD "at" FMHH12:MI AM') || '.',
       '/account/appointments', now() - interval '1 day'
from public.appointments a
join public.customers c on c.id = a.customer_id
join public.businesses b on b.id = a.business_id
join public.profiles p on p.id = c.user_id
where p.email = 'customer@tempo.app' and a.status = 'confirmed' and a.starts_at > now();

insert into public.notifications (user_id, type, title, body, link)
select p.id, 'business.pending', 'Business awaiting approval', 'Meridian Advisory registered and is waiting for review.', '/admin/businesses?status=pending'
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
where action = 'category.insert';
