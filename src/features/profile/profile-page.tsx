import { getLocale, getTranslations } from "next-intl/server";
import { cache } from "react";

import { Avatar, Person } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { StudentCard } from "@/features/card/student-card";
import { getChildren, getMyParents, type Relationship } from "@/features/parents/queries";
import { getDevice } from "@/features/push/device";
import { DeviceSettings } from "@/features/pwa/device-settings";
import { getOwnStudentId, getRecord } from "@/features/records/queries";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

type Fact = { key: string; label: string; value: React.ReactNode };

/** Who is signed in. Only admins change these, so the page has no form. */
export async function ProfilePage({ role }: { role: "student" | "lecturer" | "parent" }) {
  const profile = await requireRole(role);
  const t = await getTranslations("profile");
  const nav = await getTranslations("nav.items");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("profiles").select("email").eq("id", profile.id).single();
  if (error) throw new Error(`Could not read the profile: ${error.code}`);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-4">
        <Avatar name={profile.full_name} className="size-16" />
        <h1 className="text-xl font-bold">{nav("profile.label")}</h1>
      </div>
      <section className="flex max-w-220 flex-col gap-3">
        <Facts
          facts={[
            { key: "name", label: t("name"), value: profile.full_name },
            { key: "email", label: t("email"), value: data.email },
            ...(role === "student"
              ? await studentFacts(profile.id)
              : role === "lecturer"
                ? await lecturerFacts(profile.id)
                : []),
          ]}
        />
        <p className="text-sm text-muted-foreground">{t("changeHint")}</p>
      </section>
      {role === "student" ? <OwnCard profileId={profile.id} /> : null}
      {role === "student" ? (
        <People title={t("parents")} hint={t("parentsHint")} empty={t("noParents")} people={await getMyParents()} />
      ) : role === "parent" ? (
        <People title={t("children")} empty={t("noChildren")} people={await childPeople()} />
      ) : null}
      <DeviceSettings
        publicKey={env.vapid()?.publicKey ?? null}
        isOn={(await getDevice(profile.id)) !== null}
        isShared={profile.is_demo_account}
      />
    </div>
  );
}

async function OwnCard({ profileId }: { profileId: string }) {
  const found = await getOwnStudent(profileId);
  return found ? <StudentCard {...found} /> : null;
}

/** The student with what only this page shows. Null without student data. */
const getOwnStudent = cache(async (profileId: string) => {
  const id = await getOwnStudentId(profileId);
  const record = id && (await getRecord(id));
  if (!record) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("students").select("entry_year, status").eq("id", id).single();
  if (error) throw new Error(`Could not read the student: ${error.code}`);
  return { student: record.student, entryYear: data.entry_year, status: data.status };
});

async function studentFacts(profileId: string): Promise<Fact[]> {
  const t = await getTranslations("profile");
  const grades = await getTranslations("grades.paper");
  const locale = await getLocale();
  const found = await getOwnStudent(profileId);
  if (!found) return [];
  const { student, entryYear, status } = found;
  return [
    { key: "nim", label: grades("nim"), value: student.nim },
    { key: "program", label: grades("program"), value: `${localized(student.program, locale)} (${student.degree})` },
    { key: "faculty", label: grades("faculty"), value: localized(student.faculty, locale) },
    { key: "advisor", label: grades("advisor"), value: student.advisor ?? t("noAdvisor") },
    { key: "entry", label: t("entryYear"), value: String(entryYear) },
    { key: "status", label: t("status"), value: <StatusBadge status={`student.${status}`} /> },
  ];
}

async function lecturerFacts(profileId: string): Promise<Fact[]> {
  const grades = await getTranslations("grades.paper");
  const locale = await getLocale();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("lecturers")
    .select("nidn, faculties(name)")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the lecturer: ${error.code}`);
  if (!data) return [];
  return [
    { key: "nidn", label: "NIDN", value: data.nidn },
    { key: "faculty", label: grades("faculty"), value: localized(data.faculties?.name ?? null, locale) },
  ];
}

const childPeople = async () =>
  (await getChildren()).map(({ name, nim, relationship }) => ({ name, detail: nim, relationship }));

function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-4 rounded-md border bg-surface p-4 md:grid-cols-2 md:p-6">
      {facts.map(({ key, label, value }) => (
        <div key={key} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="font-medium [overflow-wrap:anywhere] tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type PeopleProps = {
  title: string;
  hint?: string;
  empty: string;
  people: readonly { name: string; detail?: string; relationship: Relationship }[];
};

async function People({ title, hint, empty, people }: PeopleProps) {
  const t = await getTranslations("parents.relationships");
  return (
    <section className="flex max-w-220 flex-col gap-3">
      <h2 className="text-lg font-bold">{title}</h2>
      {people.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <>
          <ul className="divide-y rounded-md border bg-surface">
            {people.map(({ name, detail, relationship }) => (
              <li
                key={`${name}-${detail ?? ""}`}
                className="flex items-center justify-between gap-4 px-4 py-2 font-medium"
              >
                <Person name={name} detail={detail} />
                <span className="font-normal text-muted-foreground">{t(relationship)}</span>
              </li>
            ))}
          </ul>
          {hint ? <p className="max-w-[70ch] text-sm text-muted-foreground">{hint}</p> : null}
        </>
      )}
    </section>
  );
}
