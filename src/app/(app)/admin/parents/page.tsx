import { getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { matches, pageOf, Pager, queryOf, SearchForm } from "@/features/admin/list-parts";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { LinkDialog, UnlinkDialog } from "@/features/parents/link-dialogs";
import { getParentLinks } from "@/features/parents/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("parents");

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const t = await getTranslations("parents");
  const nav = await getTranslations("nav.items");
  const admin = await getTranslations("admin");
  const { links, parents, students } = await getParentLinks();
  const query = queryOf(params);
  const found = links.filter(({ parent, student }) => matches(query, parent.name, student.name, student.nim));
  const { page, pages, shown } = pageOf(found, params);
  const list = { path: "/admin/parents", view: "", query };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={nav("parents.label")}>
        <LinkDialog students={students} parents={parents} />
      </PageHeader>
      <p className="max-w-[70ch] text-muted-foreground">{t("admin.intro")}</p>
      <SearchForm {...list} />
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{query ? admin("empty.search") : t("admin.empty")}</p>
      ) : (
        <DataTable
          label={nav("parents.label")}
          rows={shown}
          rowKey={({ id }) => id}
          columns={[
            {
              key: "parent",
              label: t("admin.parent"),
              isTitle: true,
              cell: ({ parent }) => <Person name={parent.name} />,
            },
            {
              key: "relationship",
              label: t("admin.relationship"),
              cell: ({ relationship }) => t(`relationships.${relationship}`),
            },
            { key: "student", label: t("admin.student"), cell: ({ student }) => <Person name={student.name} /> },
            {
              key: "nim",
              label: admin("columns.nim"),
              isExtra: true,
              cell: ({ student }) => <span className="whitespace-nowrap tabular-nums">{student.nim}</span>,
            },
            {
              key: "action",
              label: admin("columns.actions"),
              isAction: true,
              cell: ({ id, parent, student }) => (
                <UnlinkDialog link={{ id, parent: parent.name, student: student.name }} />
              ),
            },
          ]}
        />
      )}
      <Pager {...list} page={page} pages={pages} />
    </div>
  );
}
