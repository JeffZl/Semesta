import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import type { NavKey } from "@/components/app-shell/navigation";

export type Search = Promise<Record<string, string | string[] | undefined>>;

export const navMetadata = (key: NavKey) => async (): Promise<Metadata> => {
  const t = await getTranslations("nav.items");
  return { title: t(`${key}.label`) };
};

/** The page title with its buttons. On phones the buttons go below. */
export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
      <h1 className="text-xl font-bold">{title}</h1>
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}
