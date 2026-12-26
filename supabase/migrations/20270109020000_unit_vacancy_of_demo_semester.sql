-- A vacancy of a unit has no class to follow, so it follows its semester.

create or replace function public.save_assistant_vacancy(
  p_vacancy_id uuid, p_class_id uuid, p_unit text, p_location text, p_shifts text, p_description text,
  p_places integer, p_closes_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.assistant_vacancies;
  semester public.semesters;
  the_class public.classes;
  the_unit text := nullif(btrim(p_unit, E' \t\r\n'), '');
  place text := nullif(btrim(p_location, E' \t\r\n'), '');
  the_shifts text := nullif(btrim(p_shifts, E' \t\r\n'), '');
  about text := nullif(btrim(p_description, E' \t\r\n'), '');
  saved_id uuid;
begin
  perform public.lock_assistants();
  if p_vacancy_id is not null then
    select * into old from public.assistant_vacancies v where v.id = p_vacancy_id;
    if not found or not public.manages_vacancy(p_vacancy_id) then
      raise exception 'not_allowed';
    end if;
  elsif p_class_id is null then
    perform public.require_admin();
  elsif not public.teaches(p_class_id) then
    raise exception 'not_allowed';
  end if;

  select * into semester from public.semesters se where se.is_active;
  if semester.id is null or (old.id is not null and old.semester_id <> semester.id) then
    raise exception 'semester_over';
  end if;
  if old.id is null and p_class_id is not null then
    select c.* into the_class from public.classes c
    join public.courses co on co.id = c.course_id and co.kind = 'regular'
    where c.id = p_class_id and c.semester_id = semester.id and c.grades_published_at is null;
    if not found then
      raise exception 'class_over';
    end if;
    if exists (select 1 from public.assistant_vacancies v where v.class_id = p_class_id) then
      raise exception 'vacancy_exists';
    end if;
  end if;

  if (old.id is null and p_class_id is null) or (old.id is not null and old.class_id is null) then
    if the_unit is null or length(the_unit) > 200 then
      raise exception 'unit_required';
    end if;
    if place is null or length(place) > 200 then
      raise exception 'location_required';
    end if;
    if the_shifts is null or length(the_shifts) > 500 then
      raise exception 'shifts_required';
    end if;
  else
    the_unit := null;
    place := null;
    the_shifts := null;
  end if;
  if about is null or length(about) > 2000 then
    raise exception 'description_required';
  end if;
  if p_places is null or p_places not between 1 and 10 then
    raise exception 'invalid_places';
  end if;
  if old.id is not null and p_places < public.assistant_places_taken(old.id) then
    raise exception 'places_taken';
  end if;
  -- An old deadline may stay as it is while something else changes.
  if p_closes_at is null or (p_closes_at is distinct from old.closes_at and p_closes_at <= now())
    or (p_closes_at at time zone 'Asia/Jakarta')::date > semester.ends_on then
    raise exception 'invalid_deadline';
  end if;

  if old.id is not null then
    update public.assistant_vacancies
    set unit = the_unit, location = place, shifts = the_shifts, description = about, places = p_places,
      closes_at = p_closes_at
    where id = old.id;
    return old.id;
  end if;
  insert into public.assistant_vacancies (
    semester_id, class_id, unit, location, shifts, description, places, closes_at, is_demo
  )
  values (
    semester.id, p_class_id, the_unit, place, the_shifts, about, p_places, p_closes_at,
    -- A vacancy of a demo semester is demo data too, also when the owner opens it, so Reset can replace both.
    semester.is_demo
  )
  returning id into saved_id;
  return saved_id;
end;
$$;
