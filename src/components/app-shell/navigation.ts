import {
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  GraduationCap,
  Handshake,
  History,
  House,
  Landmark,
  LayoutList,
  Library,
  ListChecks,
  Mail,
  Megaphone,
  Menu,
  MessageCircle,
  MessagesSquare,
  Milestone,
  NotebookPen,
  PartyPopper,
  PencilLine,
  ScanLine,
  ScrollText,
  Sprout,
  Stamp,
  UserRound,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "@/lib/auth/roles";

/** Every destination. The path is the last part of the address, such as /student/schedule. */
export const ITEMS = {
  today: { path: "", icon: House },
  summary: { path: "", icon: House },
  firstYear: { path: "first-year", icon: Sprout },
  schedule: { path: "schedule", icon: CalendarDays },
  classes: { path: "classes", icon: BookOpen },
  scan: { path: "scan", icon: ScanLine },
  messages: { path: "messages", icon: MessageCircle },
  exams: { path: "exams", icon: PencilLine },
  krs: { path: "krs", icon: ClipboardList },
  plan: { path: "plan", icon: Milestone },
  grades: { path: "grades", icon: ScrollText },
  thesis: { path: "thesis", icon: FileText },
  internship: { path: "internship", icon: BriefcaseBusiness },
  assistants: { path: "assistants", icon: Handshake },
  status: { path: "status", icon: LayoutList },
  payments: { path: "payments", icon: Wallet },
  calendar: { path: "calendar", icon: CalendarRange },
  events: { path: "events", icon: PartyPopper },
  notifications: { path: "notifications", icon: Bell },
  profile: { path: "profile", icon: UserRound },
  leave: { path: "leave", icon: Mail },
  services: { path: "services", icon: Stamp },
  consultations: { path: "consultations", icon: CalendarClock },
  guidance: { path: "guidance", icon: MessagesSquare },
  attendance: { path: "attendance", icon: ClipboardCheck },
  semesters: { path: "semesters", icon: CalendarCheck },
  faculties: { path: "faculties", icon: Landmark },
  journals: { path: "journals", icon: NotebookPen },
  courses: { path: "courses", icon: Library },
  users: { path: "users", icon: Users },
  graduation: { path: "graduation", icon: GraduationCap },
  evaluations: { path: "evaluations", icon: ListChecks },
  history: { path: "history", icon: History },
  parents: { path: "parents", icon: UsersRound },
  announcements: { path: "announcements", icon: Megaphone },
  demo: { path: "demo", icon: FlaskConical },
  more: { path: "more", icon: Menu },
} as const satisfies Record<string, { path: string; icon: LucideIcon }>;

export type NavKey = keyof typeof ITEMS;
export type NavGroup = "study" | "academic" | "finance" | "campus";

type RoleNavigation = {
  groups: readonly (readonly [NavGroup, readonly NavKey[]])[];
  /** In the header on wide screens, and under "Lainnya" on phones. */
  account: readonly NavKey[];
  /** Four items. "Lainnya" is always added as the fifth. */
  bottom: readonly [NavKey, NavKey, NavKey, NavKey];
};

export const NAVIGATION: Record<Role, RoleNavigation> = {
  student: {
    groups: [
      ["study", ["today", "firstYear", "schedule", "scan", "classes", "messages", "exams"]],
      [
        "academic",
        [
          "krs",
          "plan",
          "grades",
          "thesis",
          "internship",
          "assistants",
          "graduation",
          "status",
          "services",
          "consultations",
          "calendar",
        ],
      ],
      ["finance", ["payments"]],
      ["campus", ["events"]],
    ],
    account: ["notifications", "profile"],
    bottom: ["today", "schedule", "scan", "classes"],
  },
  lecturer: {
    groups: [
      ["study", ["today", "schedule", "classes", "messages", "leave", "services"]],
      ["academic", ["guidance", "consultations", "thesis", "internship", "assistants", "evaluations", "calendar"]],
      ["campus", ["events"]],
    ],
    account: ["notifications", "profile"],
    bottom: ["today", "schedule", "classes", "guidance"],
  },
  parent: {
    groups: [
      ["study", ["summary", "schedule", "attendance"]],
      ["academic", ["grades", "status", "graduation", "calendar"]],
      ["finance", ["payments"]],
    ],
    account: ["notifications", "profile"],
    bottom: ["summary", "attendance", "grades", "payments"],
  },
  admin: {
    groups: [
      ["study", ["summary", "classes", "journals", "courses", "exams"]],
      [
        "academic",
        [
          "semesters",
          "faculties",
          "krs",
          "thesis",
          "internship",
          "assistants",
          "graduation",
          "status",
          "services",
          "evaluations",
          "history",
          "calendar",
        ],
      ],
      ["finance", ["payments"]],
      ["campus", ["users", "firstYear", "parents", "announcements", "events", "demo"]],
    ],
    account: [],
    bottom: ["summary", "classes", "users", "demo"],
  },
};

export function navHref(role: Role, key: NavKey): string {
  const { path } = ITEMS[key];
  return path ? `/${role}/${path}` : `/${role}`;
}

export const navKeys = (role: Role): NavKey[] => [
  ...NAVIGATION[role].groups.flatMap(([, keys]) => keys),
  ...NAVIGATION[role].account,
];

/** The destination an address belongs to. A class page belongs to "classes". */
export function navKeyForPath(role: Role, pathname: string): NavKey | undefined {
  const [, root, segment = ""] = pathname.split("/");
  if (root !== role) return undefined;
  if (segment === ITEMS.more.path) return "more";
  return navKeys(role).find((key) => ITEMS[key].path === segment);
}
