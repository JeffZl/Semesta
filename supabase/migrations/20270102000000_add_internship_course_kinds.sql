-- Kerja Praktik and Kuliah Kerja Nyata become their own kinds of course, without weekly sessions.
-- On its own, because a new value can only be used after it is saved.
alter type public.course_kind add value if not exists 'internship';
alter type public.course_kind add value if not exists 'community';
