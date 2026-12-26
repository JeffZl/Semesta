import type { CourseKind } from "@/lib/academic/krs";

export type Localized = { id: string; en: string; zh: string };

export type CourseSpec = {
  code: string;
  name: Localized;
  sks: number;
  semester: number;
  kind: CourseKind;
  requires: readonly string[];
};

export type ProgramKey = "IF" | "SI" | "MN" | "AK";
export type FacultyKey = "FTI" | "FEB";

export const FACULTIES: readonly { code: FacultyKey; name: Localized }[] = [
  {
    code: "FTI",
    name: { id: "Fakultas Teknologi Informasi", en: "Faculty of Information Technology", zh: "信息技术学院" },
  },
  {
    code: "FEB",
    name: { id: "Fakultas Ekonomi dan Bisnis", en: "Faculty of Economics and Business", zh: "经济与商学院" },
  },
];

export const PROGRAMS: readonly {
  code: ProgramKey;
  faculty: FacultyKey;
  name: Localized;
  registrationFee: number;
  feePerSks: number;
}[] = [
  {
    code: "IF",
    faculty: "FTI",
    name: { id: "Informatika", en: "Informatics", zh: "计算机科学" },
    registrationFee: 1_500_000,
    feePerSks: 250_000,
  },
  {
    code: "SI",
    faculty: "FTI",
    name: { id: "Sistem Informasi", en: "Information Systems", zh: "信息系统" },
    registrationFee: 1_500_000,
    feePerSks: 235_000,
  },
  {
    code: "MN",
    faculty: "FEB",
    name: { id: "Manajemen", en: "Management", zh: "管理学" },
    registrationFee: 1_350_000,
    feePerSks: 215_000,
  },
  {
    code: "AK",
    faculty: "FEB",
    name: { id: "Akuntansi", en: "Accounting", zh: "会计学" },
    registrationFee: 1_350_000,
    feePerSks: 220_000,
  },
];

const course = (
  code: string,
  sks: number,
  id: string,
  en: string,
  zh: string,
  requires: readonly string[] = [],
): CourseSpec => ({
  code,
  name: { id, en, zh },
  sks,
  // The first digit of the code is the recommended semester.
  semester: Number(code[2]),
  kind: "regular",
  requires,
});

/** The whole Informatics curriculum: 144 SKS over eight semesters. */
const INFORMATICS: readonly CourseSpec[] = [
  course("IF101", 3, "Kalkulus I", "Calculus I", "微积分 I"),
  course("IF102", 3, "Logika Informatika", "Logic for Computing", "计算机逻辑"),
  course("IF103", 4, "Algoritma dan Pemrograman", "Algorithms and Programming", "算法与程序设计"),
  course("IF104", 3, "Pengantar Teknologi Informasi", "Introduction to Information Technology", "信息技术导论"),
  course("IF105", 2, "Bahasa Inggris I", "English I", "英语 I"),
  course("IF106", 2, "Pancasila", "Pancasila", "潘查希拉"),
  course("IF107", 2, "Pendidikan Agama", "Religious Education", "宗教教育"),

  course("IF201", 3, "Kalkulus II", "Calculus II", "微积分 II", ["IF101"]),
  course("IF202", 3, "Matematika Diskrit", "Discrete Mathematics", "离散数学", ["IF102"]),
  course("IF203", 4, "Struktur Data", "Data Structures", "数据结构", ["IF103"]),
  course("IF204", 3, "Organisasi Komputer", "Computer Organization", "计算机组成"),
  course("IF205", 3, "Statistika dan Probabilitas", "Statistics and Probability", "概率与统计"),
  course("IF206", 2, "Bahasa Inggris II", "English II", "英语 II", ["IF105"]),
  course("IF207", 2, "Kewarganegaraan", "Civic Education", "公民教育"),

  course("IF301", 4, "Basis Data", "Databases", "数据库", ["IF203"]),
  course("IF302", 4, "Pemrograman Berorientasi Objek", "Object-Oriented Programming", "面向对象程序设计", ["IF103"]),
  course("IF303", 3, "Sistem Operasi", "Operating Systems", "操作系统", ["IF204"]),
  course("IF304", 3, "Interaksi Manusia dan Komputer", "Human-Computer Interaction", "人机交互"),
  course("IF305", 3, "Aljabar Linear", "Linear Algebra", "线性代数", ["IF101"]),
  course("IF306", 2, "Bahasa Indonesia", "Indonesian Language", "印尼语"),
  course("IF307", 2, "Kewirausahaan", "Entrepreneurship", "创业学"),

  course("IF401", 4, "Pemrograman Web", "Web Programming", "Web 程序设计", ["IF301"]),
  course("IF402", 3, "Jaringan Komputer", "Computer Networks", "计算机网络", ["IF204"]),
  course("IF403", 3, "Desain dan Analisis Algoritma", "Design and Analysis of Algorithms", "算法设计与分析", ["IF203"]),
  course("IF404", 3, "Rekayasa Perangkat Lunak", "Software Engineering", "软件工程", ["IF302"]),
  course("IF405", 3, "Teori Bahasa dan Automata", "Formal Languages and Automata", "形式语言与自动机"),
  course("IF406", 2, "Etika Profesi", "Professional Ethics", "职业道德"),
  course("IF407", 2, "Teknik Presentasi", "Presentation Skills", "演讲技巧"),

  course("IF501", 3, "Pemrograman Web Lanjut", "Advanced Web Programming", "高级 Web 程序设计", ["IF401"]),
  course("IF502", 3, "Keamanan Informasi", "Information Security", "信息安全", ["IF402"]),
  course("IF503", 3, "Kecerdasan Buatan", "Artificial Intelligence", "人工智能", ["IF202"]),
  course("IF504", 4, "Pemrograman Bergerak", "Mobile Programming", "移动应用开发", ["IF302"]),
  course("IF505", 3, "Manajemen Proyek TI", "IT Project Management", "信息技术项目管理", ["IF404"]),
  course("IF506", 2, "Metodologi Penelitian", "Research Methods", "研究方法"),
  course("IF507", 3, "Analisis Data", "Data Analysis", "数据分析", ["IF205"]),

  course("IF601", 3, "Pembelajaran Mesin", "Machine Learning", "机器学习", ["IF503"]),
  course("IF602", 3, "Komputasi Awan", "Cloud Computing", "云计算", ["IF402"]),
  course("IF603", 3, "Sistem Terdistribusi", "Distributed Systems", "分布式系统", ["IF303"]),
  course("IF604", 3, "Pengujian Perangkat Lunak", "Software Testing", "软件测试", ["IF404"]),
  course("IF605", 3, "Grafika Komputer", "Computer Graphics", "计算机图形学", ["IF305"]),
  { ...course("IF606", 3, "Kerja Praktik", "Internship", "专业实习"), kind: "internship" },
  course("IF607", 2, "Technopreneurship", "Technology Entrepreneurship", "科技创业", ["IF307"]),

  course("IF701", 3, "Visi Komputer", "Computer Vision", "计算机视觉", ["IF601"]),
  course("IF702", 3, "Pemrosesan Bahasa Alami", "Natural Language Processing", "自然语言处理", ["IF601"]),
  course("IF703", 3, "Internet of Things", "Internet of Things", "物联网", ["IF402"]),
  course("IF704", 3, "Audit Sistem Informasi", "Information Systems Auditing", "信息系统审计", ["IF502"]),
  course("IF705", 3, "Kapita Selekta Informatika", "Selected Topics in Informatics", "计算机科学专题"),
  { ...course("IF706", 2, "Kuliah Kerja Nyata", "Community Service Program", "社会实践"), kind: "community" },

  { ...course("IF801", 6, "Skripsi", "Undergraduate Thesis", "毕业论文", ["IF506"]), kind: "thesis" },
];

/** The other programs have the semesters that the demo needs. */
const OTHERS: readonly CourseSpec[] = [
  course("SI101", 3, "Pengantar Sistem Informasi", "Introduction to Information Systems", "信息系统导论"),
  course("SI102", 3, "Dasar Pemrograman", "Programming Fundamentals", "程序设计基础"),
  course("SI103", 3, "Matematika Bisnis", "Business Mathematics", "商务数学"),
  course("SI104", 3, "Pengantar Manajemen", "Introduction to Management", "管理学导论"),
  course("SI105", 2, "Bahasa Inggris I", "English I", "英语 I"),
  course("SI201", 3, "Konsep Basis Data", "Database Concepts", "数据库概念", ["SI102"]),
  course("SI202", 3, "Proses Bisnis", "Business Processes", "业务流程", ["SI104"]),
  course("SI203", 3, "Pemrograman Visual", "Visual Programming", "可视化程序设计", ["SI102"]),
  course("SI204", 3, "Statistika Bisnis", "Business Statistics", "商务统计", ["SI103"]),
  course("SI205", 2, "Bahasa Inggris II", "English II", "英语 II", ["SI105"]),
  course("SI301", 3, "Analisis Sistem", "Systems Analysis", "系统分析", ["SI202"]),
  course("SI302", 3, "Sistem Basis Data", "Database Systems", "数据库系统", ["SI201"]),
  course("SI303", 3, "Sistem Informasi Akuntansi", "Accounting Information Systems", "会计信息系统"),
  course("SI304", 3, "Desain Antarmuka", "Interface Design", "界面设计"),
  course("SI305", 2, "Etika Teknologi Informasi", "IT Ethics", "信息技术伦理"),

  course("MN101", 3, "Pengantar Bisnis", "Introduction to Business", "商学导论"),
  course("MN102", 3, "Dasar Manajemen", "Fundamentals of Management", "管理学基础"),
  course("MN103", 3, "Ekonomi Mikro", "Microeconomics", "微观经济学"),
  course("MN104", 3, "Matematika Ekonomi", "Mathematics for Economics", "经济数学"),
  course("MN105", 2, "Bahasa Inggris Bisnis I", "Business English I", "商务英语 I"),
  course("MN201", 3, "Ekonomi Makro", "Macroeconomics", "宏观经济学", ["MN103"]),
  course("MN202", 3, "Perilaku Organisasi", "Organizational Behavior", "组织行为学", ["MN102"]),
  course("MN203", 3, "Dasar Akuntansi", "Fundamentals of Accounting", "会计学基础"),
  course("MN204", 3, "Statistika Ekonomi", "Economic Statistics", "经济统计学", ["MN104"]),
  course("MN205", 2, "Bahasa Inggris Bisnis II", "Business English II", "商务英语 II", ["MN105"]),
  course("MN301", 3, "Manajemen Pemasaran", "Marketing Management", "市场营销管理", ["MN101"]),
  course("MN302", 3, "Manajemen Keuangan", "Financial Management", "财务管理", ["MN203"]),
  course("MN303", 3, "Manajemen Sumber Daya Manusia", "Human Resource Management", "人力资源管理", ["MN202"]),
  course("MN304", 3, "Manajemen Operasi", "Operations Management", "运营管理"),
  course("MN305", 2, "Komunikasi Bisnis", "Business Communication", "商务沟通"),

  course("AK101", 3, "Pengantar Akuntansi I", "Introduction to Accounting I", "会计学导论 I"),
  course("AK102", 3, "Pengantar Ekonomi", "Introduction to Economics", "经济学导论"),
  course("AK103", 3, "Matematika Keuangan", "Financial Mathematics", "金融数学"),
  course("AK104", 3, "Hukum Bisnis", "Business Law", "商法"),
  course("AK105", 2, "Bahasa Inggris I", "English I", "英语 I"),
  course("AK201", 3, "Pengantar Akuntansi II", "Introduction to Accounting II", "会计学导论 II", ["AK101"]),
  course("AK202", 3, "Akuntansi Biaya", "Cost Accounting", "成本会计", ["AK101"]),
  course("AK203", 3, "Perpajakan I", "Taxation I", "税务 I"),
  course("AK204", 3, "Statistika", "Statistics", "统计学", ["AK103"]),
  course("AK205", 2, "Bahasa Inggris II", "English II", "英语 II", ["AK105"]),
  course("AK301", 3, "Akuntansi Keuangan Menengah", "Intermediate Financial Accounting", "中级财务会计", ["AK201"]),
  course("AK302", 3, "Akuntansi Manajemen", "Management Accounting", "管理会计", ["AK202"]),
  course("AK303", 3, "Perpajakan II", "Taxation II", "税务 II", ["AK203"]),
  course("AK304", 3, "Komputer Akuntansi", "Computerized Accounting", "计算机会计", ["AK201"]),
  course("AK305", 2, "Etika Bisnis", "Business Ethics", "商业伦理"),
];

export const COURSES: readonly CourseSpec[] = [...INFORMATICS, ...OTHERS];

/**
 * What each term offers. The demo student is in semester 5 during ganjil and semester 4 during genap.
 * The first main course is taught twice by the demo lecturer, who also teaches the second one.
 */
export const OFFERINGS = {
  ganjil: {
    mainSemester: 5,
    lowerSemester: 3,
    main: ["IF501", "IF502", "IF503", "IF504", "IF505", "IF506"],
    lower: ["IF301", "IF302", "IF303", "IF304"],
    /** Failed two semesters ago, and taken again now. */
    retake: "IF303",
    /** Passed with a C, and offered now, so it can be improved. */
    improvable: "IF304",
    others: [
      "SI301",
      "SI302",
      "SI303",
      "SI304",
      "MN301",
      "MN302",
      "MN303",
      "MN304",
      "AK301",
      "AK302",
      "AK303",
      "AK304",
    ],
  },
  genap: {
    mainSemester: 4,
    lowerSemester: 2,
    main: ["IF401", "IF402", "IF403", "IF404", "IF405", "IF406"],
    lower: ["IF202", "IF203", "IF204", "IF205"],
    retake: "IF202",
    improvable: "IF205",
    others: [
      "SI201",
      "SI202",
      "SI203",
      "SI204",
      "MN201",
      "MN202",
      "MN203",
      "MN204",
      "AK201",
      "AK202",
      "AK203",
      "AK204",
    ],
  },
} as const;

/** Taken by those in their first semester. In a genap the newest students take the lower courses above. */
export const FIRST_COURSES = ["IF101", "IF102", "IF103", "IF104", "IF105", "IF106", "IF107"] as const;

export const THESIS_COURSE = "IF801";
/** Kerja Praktik and Kuliah Kerja Nyata, without sessions. */
export const INTERNSHIP_COURSES = { internship: "IF606", community: "IF706" } as const;
