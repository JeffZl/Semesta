import { getTranslations } from "next-intl/server";

import type { NavKey } from "@/components/app-shell/navigation";
import { requireRole } from "@/lib/auth/session";

import { ChildSelect } from "./child-select";
import { getChildren, getChosenChild, type Child } from "./queries";

type Props = { title: NavKey; children: (child: Child, picker: React.ReactNode) => React.ReactNode };

/** Every page of a parent is about one child. Says what to do when nobody is linked yet. */
export async function ChildPage({ title, children }: Props) {
  await requireRole("parent");
  const [all, child] = await Promise.all([getChildren(), getChosenChild()]);
  const t = await getTranslations("parents");
  if (!child) {
    const nav = await getTranslations("nav.items");
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">{nav(`${title}.label`)}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t("noChild")}</p>
      </div>
    );
  }
  return children(
    child,
    all.length > 1 ? (
      <div className="flex flex-col gap-2 md:max-w-xs">
        <ChildSelect
          key={child.id}
          label={t("pick")}
          value={child.id}
          options={all.map(({ id, name }) => ({ value: id, label: name }))}
        />
      </div>
    ) : (
      <p className="font-medium">{child.name}</p>
    ),
  );
}
