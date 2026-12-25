import { navMetadata } from "@/features/admin/page-parts";
import { ChildPage } from "@/features/parents/child-page";
import { getChildClasses, getChildSchedule } from "@/features/parents/queries";
import { SchedulePage, type ScheduleSearch } from "@/features/schedule/schedule-page";

export const generateMetadata = navMetadata("schedule");

export default function Page({ searchParams }: { searchParams: ScheduleSearch }) {
  return (
    <ChildPage title="schedule">
      {(child, picker) => (
        <SchedulePage
          role="parent"
          searchParams={searchParams}
          child={{
            picker,
            getEntries: (from, to) => getChildSchedule(child.id, from, to),
            hasSessions: async () => (await getChildClasses(child.id)).length > 0,
          }}
        />
      )}
    </ChildPage>
  );
}
