import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppShell } from "@/components/app-shell/app-shell";
import { navKeyForPath } from "@/components/app-shell/navigation";
import { MorePage } from "@/components/more-page";
import { NotReady } from "@/components/not-ready";
import { hiddenPages } from "@/features/first-year/hidden-pages";
import { countUnread } from "@/features/learning/queries";
import type { Role } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";

type PageProps = { params: Promise<{ slug: string[] }> };

/** The layout, "Lainnya", and not-yet-built pages are the same for all four roles. */
export function roleLayout(role: Role) {
  return async function RoleLayout({ children }: { children: React.ReactNode }) {
    const profile = await requireRole(role);
    return <AppShell profile={profile}>{children}</AppShell>;
  };
}

const findKey = async (role: Role, { params }: PageProps) => {
  const { slug } = await params;
  return slug.length > 1 ? undefined : navKeyForPath(role, `/${role}/${slug[0] ?? ""}`);
};

export function rolePage(role: Role) {
  return async function RolePage(props: PageProps) {
    const profile = await requireRole(role);
    const key = await findKey(role, props);
    if (!key) notFound();
    return key === "more" ? (
      <MorePage role={role} unread={await countUnread(profile.id)} hidden={await hiddenPages(profile)} />
    ) : (
      <NotReady role={role} page={key} />
    );
  };
}

export function rolePageMetadata(role: Role) {
  return async function generateMetadata(props: PageProps): Promise<Metadata> {
    const key = await findKey(role, props);
    if (!key) return {};
    const t = await getTranslations("nav.items");
    return { title: t(`${key}.label`) };
  };
}
