import { getTranslations } from "next-intl/server";

import { hiddenPages } from "@/features/first-year/hidden-pages";
import { countUnread } from "@/features/learning/queries";
import type { Profile } from "@/lib/auth/session";
import { env } from "@/lib/env";

import { BottomBar } from "./bottom-bar";
import { Header } from "./header";
import { NAVIGATION } from "./navigation";
import { Sidebar } from "./sidebar";

/**
 * The frame around every signed-in page. Only CSS decides between phone, tablet, and desktop,
 * so rotating a device never rebuilds the page and typed text stays.
 */
export async function AppShell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const t = await getTranslations("nav");
  const isDemoMode = env.isDemoMode();
  const hidden = await hiddenPages(profile);
  const unread = NAVIGATION[profile.role].account.includes("notifications") ? await countUnread(profile.id) : 0;

  return (
    <>
      <a
        href="#content"
        className="fixed top-2 left-2 z-50 flex min-h-11 -translate-y-20 items-center rounded-md bg-primary px-4 text-primary-foreground focus:translate-y-0"
      >
        {t("skip")}
      </a>
      <Sidebar role={profile.role} hidden={hidden} />
      <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-22 lg:pl-64">
        <Header
          role={profile.role}
          name={profile.full_name}
          isDemoMode={isDemoMode}
          canSwitchRole={profile.is_demo_account}
          unread={unread}
          hidden={hidden}
        />
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto w-full max-w-300 flex-1 px-4 py-6 outline-none md:px-8 md:py-8"
        >
          {children}
        </main>
      </div>
      <BottomBar role={profile.role} hidden={hidden} unread={unread} />
    </>
  );
}
