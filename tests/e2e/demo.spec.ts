import { expect, test, type Browser, type Page, type Request } from "@playwright/test";

import { encodeQR } from "qr";

import { createCode } from "@/lib/attendance/qr-code";
import { createCardCode } from "@/lib/card/card-code";
import { addDays, atJakarta, isWeekend, jakartaDate, mondayOf } from "@/lib/academic/dates";
import { semesterStartFor, termOfStart } from "@/lib/academic/semester";
import { COURSES, OFFERINGS } from "@/lib/demo/curriculum";
import { PERIOD_WEEK } from "@/lib/demo/periods";

import { authFile, chooseLanguage, layoutProblems, LOCALES } from "./helpers";

// These tests replace the demo data, so they run one after another.
test.describe.configure({ mode: "serial" });

const isAction = (request: Request) => request.method() === "POST" && Boolean(request.headers()["next-action"]);
const generatedAt = (page: Page) => page.getByRole("definition").nth(1).textContent();

/** Usually a few seconds. The cloud database sometimes pauses, and stops a replacement only after 45 seconds. */
const REPLACE_MS = 50_000;

async function replaceData(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  const sent = page.waitForRequest(isAction);
  await page.getByRole("alertdialog").getByRole("button", { name: button }).click();
  return sent;
}

/** New data for another period, as the owner. */
async function generatePeriod(browser: Browser, period: "KRS" | "Normal" | "Semester antara") {
  test.setTimeout(2 * REPLACE_MS);
  const context = await browser.newContext({ storageState: authFile("owner") });
  const page = await context.newPage();
  await page.goto("/admin/demo");
  await page.getByRole("radio", { name: new RegExp(`^${period}`) }).check();
  await replaceData(page, "Buat Data Demo");
  await expect(page.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: REPLACE_MS });
  await context.close();
}

const SIZES = [
  { width: 360, height: 800 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];
/** Every one of these pages, in every language and at every size. */
async function expectToFit(page: Page, paths: readonly string[]) {
  for (const path of paths) {
    for (const locale of LOCALES) {
      await chooseLanguage(page, locale);
      await page.goto(path);
      await expect(page.locator(`html[lang^="${locale}"]`)).toBeAttached();
      for (const size of SIZES) {
        await page.setViewportSize(size);
        await expect
          .poll(() => layoutProblems(page), { message: `${path} ${locale} ${size.width}`, timeout: 3000 })
          .toEqual([]);
      }
    }
  }
}

/** On the page of an open bill: a dummy number, then the simulated payment. */
async function payBill(page: Page, bank: "Bank Demo A" | "Bank Demo B") {
  await page.getByRole("radio", { name: bank }).check();
  await page.getByRole("button", { name: "Buat nomor virtual account" }).click();
  await expect(page.getByText(/^0000( \d{4}){3}$/)).toBeVisible();
  await expect(page.getByText("DEMO - bukan nomor asli, jangan transfer")).toBeVisible();
  await page.getByRole("button", { name: "Simulasikan Pembayaran" }).click();
  await expect(page.getByRole("heading", { name: "Kuitansi Pembayaran" })).toBeVisible();
}

/** On the grades page of a student: the first class that waits. Returns its name. */
async function evaluateNext(page: Page): Promise<string> {
  const open = page.getByRole("button", { name: /^Isi evaluasi / }).first();
  const course = (await open.getAttribute("aria-label"))!.replace("Isi evaluasi ", "");
  await open.click();
  const dialog = page.getByRole("dialog");
  for (const question of await dialog.getByRole("group").all()) {
    await question.getByRole("radio", { name: "4", exact: true }).check();
  }
  await dialog.getByRole("button", { name: "Kirim evaluasi" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: `Isi evaluasi ${course}` })).toHaveCount(0);
  return course;
}

test("only the owner can replace the data, even by copying the owner's request", async ({ browser }) => {
  // Three times new data, and the first pages still have to compile.
  test.setTimeout(4 * REPLACE_MS);
  const ownerContext = await browser.newContext({ storageState: authFile("owner") });
  const owner = await ownerContext.newPage();
  await owner.goto("/admin/demo");

  await owner.getByRole("radio", { name: /^KRS/ }).check();
  const generate = await replaceData(owner, "Buat Data Demo");
  await expect(owner.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: REPLACE_MS });
  await expect(owner.getByRole("definition").first()).toHaveText("KRS");

  const reset = await replaceData(owner, "Reset Data Demo");
  await expect(owner.getByText("Data demo sudah direset.")).toBeVisible({ timeout: REPLACE_MS });
  await expect(owner.getByRole("definition").first()).toHaveText("KRS");

  const visitorContext = await browser.newContext({ storageState: authFile("admin") });
  const visitor = await visitorContext.newPage();
  await visitor.goto("/admin/demo");
  await expect(visitor.getByText("Hanya pemilik Semesta yang bisa membuat dan mereset data demo.")).toBeVisible();
  await expect(visitor.getByText("Hanya pemilik Semesta yang bisa menghentikan kiriman.")).toBeVisible();
  await expect(visitor.getByRole("button", { name: /kiriman/ })).toHaveCount(0);
  await expect(visitor.getByRole("button", { name: /Buat Data Demo|Reset Data Demo/ })).toHaveCount(0);
  const before = await generatedAt(visitor);

  for (const request of [generate, reset]) {
    const headers = request.headers();
    const response = await visitorContext.request.post(request.url(), {
      headers: {
        "next-action": headers["next-action"]!,
        "content-type": headers["content-type"]!,
        accept: headers.accept!,
        origin: new URL(request.url()).origin,
      },
      data: request.postData()!,
    });
    expect(await response.text()).toContain('"code":"not_allowed"');
  }
  await visitor.reload();
  expect(await generatedAt(visitor)).toBe(before);

  await owner.getByRole("radio", { name: /^Normal/ }).check();
  await replaceData(owner, "Buat Data Demo");
  await expect(owner.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: REPLACE_MS });
  await Promise.all([ownerContext.close(), visitorContext.close()]);
});

test.describe("public demo admin", () => {
  test.use({ storageState: authFile("admin") });

  test("can start one live class, and gets the same one again", async ({ page }) => {
    await page.goto("/admin/demo");
    const button = page.getByRole("button", { name: "Mulai Kelas Sekarang" });
    await button.click();
    const result = page.getByText(/Ruang Demo, sampai pukul \d{2}[.:]\d{2}/);
    await expect(result).toBeVisible();
    await expect(page.getByText(/kelas LIVE/)).toBeVisible();
    const first = await result.textContent();

    await page.reload();
    await button.click();
    await expect(result).toHaveText(first!);
  });
});

test("the nightly address is closed without the secret", async ({ request }) => {
  for (const headers of [undefined, { authorization: "Bearer salah" }, { authorization: "Bearer undefined" }]) {
    expect((await request.get("/api/cron/demo-reset", { headers })).status()).toBe(401);
  }
});

test("a lecturer moves and cancels a session, and the student sees both", async ({ browser }) => {
  const [lecturerContext, studentContext] = await Promise.all([
    browser.newContext({ storageState: authFile("lecturer") }),
    browser.newContext({ storageState: authFile("student") }),
  ]);
  const [lecturer, student] = await Promise.all([lecturerContext.newPage(), studentContext.newPage()]);
  // Three weeks ahead, moved to a Sunday morning when nothing else happens.
  const monday = addDays(mondayOf(jakartaDate(new Date())), 21);
  const sunday = addDays(monday, 6);

  await lecturer.goto(`/lecturer/schedule?date=${monday}`);
  const session = lecturer.locator("main ul a:visible").first();
  const path = (await session.getAttribute("href"))!;
  await session.click();
  await lecturer.getByRole("button", { name: "Jadwalkan ulang" }).click();
  await lecturer.getByRole("button", { name: "Simpan jadwal baru" }).click();
  await expect(lecturer.getByText("Tulis alasan singkat")).toBeVisible();

  await lecturer.getByLabel("Tanggal").fill(sunday);
  await lecturer.getByLabel("Mulai").fill("06:00");
  await lecturer.getByLabel("Selesai").fill("07:30");
  await lecturer.getByLabel("Ruangan").fill("Ruang Uji");
  await lecturer.getByLabel("Alasan").fill("Uji pindah jadwal");
  await lecturer.getByRole("button", { name: "Simpan jadwal baru" }).click();
  await expect(lecturer.getByText("Jadwal baru tersimpan")).toBeVisible();

  const studentPath = path.replace("/lecturer/", "/student/");
  // The demo lecturer also teaches a section that the demo student does not take.
  await student.goto(studentPath);
  const isEnrolled = (await student.getByRole("link", { name: "Kembali ke jadwal" }).count()) > 0;
  if (isEnrolled) {
    await expect(student.getByText("Dijadwal ulang")).toBeVisible();
    await expect(student.getByText("Alasan: Uji pindah jadwal")).toBeVisible();
    await expect(student.getByText("Ruang Uji")).toBeVisible();
    await expect(student.getByRole("button", { name: "Jadwalkan ulang" })).toHaveCount(0);
    await student.goto(`/student/schedule?date=${sunday}&view=day`);
    await expect(student.getByRole("article").filter({ hasText: "Ruang Uji" })).toBeVisible();
  }

  await lecturer.getByRole("button", { name: "Batalkan pertemuan" }).click();
  const dialog = lecturer.getByRole("alertdialog");
  await dialog.getByLabel("Alasan").fill("Uji batal");
  await dialog.getByRole("button", { name: "Batalkan pertemuan" }).click();
  await expect(lecturer.getByText("Pertemuan dibatalkan dan mahasiswa")).toBeVisible();
  await expect(lecturer.getByText("Dibatalkan", { exact: true })).toBeVisible();
  if (isEnrolled) {
    await student.goto(studentPath);
    await expect(student.getByText("Alasan: Uji batal")).toBeVisible();
  }
  await Promise.all([lecturerContext.close(), studentContext.close()]);
});

test("the Join button opens 15 minutes early and closes at the end", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFile("student") });
  const page = await context.newPage();
  const today = jakartaDate(new Date());
  // The online class is on today's weekday, or on Thursday when today is in the weekend.
  let entry = page.getByRole("article").filter({ has: page.getByText("Online", { exact: true }) });
  for (const date of [today, addDays(mondayOf(today), 3)]) {
    await page.goto(`/student/schedule?date=${date}&view=day`);
    if ((await entry.count()) > 0) break;
  }
  const row = page.getByRole("listitem").filter({ has: entry }).last();
  const [start, end] = (await row.innerText()).match(/\d{2}\.\d{2}/g)!.map((time) => time.replace(".", ":"));
  await entry.getByRole("link").first().click();
  await page.waitForURL(/schedule\/[0-9a-f-]{36}/);
  const day = new URL((await page.getByRole("link", { name: "Kembali ke jadwal" }).getAttribute("href"))!, page.url());
  const at = (time: string, minutes: number, seconds = 0) =>
    new Date(atJakarta(day.searchParams.get("date")!, time).getTime() + minutes * 60_000 + seconds * 1000);
  entry = page.locator("main");

  const join = page.getByRole("link", { name: "Gabung" });
  await page.clock.setFixedTime(at(start!, -15, -1));
  await page.reload();
  await expect(page.getByRole("button", { name: /Bisa digabung mulai/ })).toBeDisabled();
  await expect(join).toHaveCount(0);

  await page.clock.setFixedTime(at(start!, -15));
  await page.reload();
  await expect(join).toHaveAttribute("href", /^https:\/\/meet\.example\.com\//);
  await expect(join).toHaveAttribute("rel", /noopener/);

  await page.clock.setFixedTime(at(end!, 0));
  await page.reload();
  await expect(join).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Bisa digabung/ })).toHaveCount(0);
  await context.close();
});

test("an admin adds, changes, and deletes records, and nobody else can", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFile("admin") });
  const page = await context.newPage();
  const dialog = page.getByRole("dialog");
  const row = (text: string) => page.getByRole("row").filter({ hasText: text });

  await page.goto("/admin/faculties");
  await page.getByRole("button", { name: "Tambah fakultas" }).click();
  await dialog.getByRole("button", { name: "Tambah fakultas" }).click();
  await expect(dialog.getByText("Bagian ini wajib diisi.")).toHaveCount(2);
  await dialog.getByLabel("Kode").fill("FTI");
  await dialog.getByLabel("Nama (Indonesia)").fill("Fakultas Uji");
  await dialog.getByRole("button", { name: "Tambah fakultas" }).click();
  await expect(dialog.getByText("Ini sudah dipakai.")).toBeVisible();
  await dialog.getByLabel("Kode").fill("UJI");
  const sent = page.waitForRequest(isAction);
  await dialog.getByRole("button", { name: "Tambah fakultas" }).click();
  const request = await sent;
  await expect(dialog).toHaveCount(0);
  await expect(row("Fakultas Uji")).toBeVisible();

  // The same request from a student is refused.
  const studentContext = await browser.newContext({ storageState: authFile("student") });
  const response = await studentContext.request.post(request.url(), {
    headers: {
      "next-action": request.headers()["next-action"]!,
      "content-type": request.headers()["content-type"]!,
      accept: request.headers().accept!,
      origin: new URL(request.url()).origin,
    },
    data: request.postData()!.replace("UJI", "UJI2"),
  });
  expect(await response.text()).toContain('"code":"not_allowed"');
  await studentContext.close();

  await page.getByRole("button", { name: "Ubah Fakultas Uji" }).click();
  await dialog.getByLabel("Nama (Inggris)").fill("Test Faculty");
  await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Ubah Fakultas Uji" }).click();
  await expect(dialog.getByLabel("Nama (Inggris)")).toHaveValue("Test Faculty");
  await page.keyboard.press("Escape");

  const confirm = page.getByRole("alertdialog");
  await page.getByRole("button", { name: "Hapus Fakultas Teknologi Informasi" }).click();
  await confirm.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(confirm.getByText("masih dipakai data lain")).toBeVisible();
  await confirm.getByRole("button", { name: "Batal" }).click();
  await page.getByRole("button", { name: "Hapus Fakultas Uji" }).click();
  await confirm.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(row("Fakultas Uji")).toHaveCount(0);

  await page.goto("/admin/classes");
  await page.getByRole("button", { name: "Tambah kelas" }).click();
  await dialog.getByLabel("Mata kuliah").selectOption({ index: 1 });
  await dialog.getByLabel("Dosen").selectOption({ index: 1 });
  await dialog.getByLabel("Kelas").fill("UJI");
  await dialog.getByRole("button", { name: "Tambah kelas" }).click();
  await expect(dialog.getByText("Pilih hari dan jam")).toBeVisible();
  await dialog.getByLabel("Hari", { exact: true }).selectOption({ label: "Minggu" });
  await dialog.getByLabel("Ruangan").fill("Ruang Uji 2");
  await dialog.getByLabel("Jam mulai").fill("05:00");
  await dialog.getByLabel("Jam selesai").fill("05:50");
  await dialog.getByRole("button", { name: "Tambah kelas" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: /kelas UJI/ }).click();
  await expect(page.getByRole("table", { name: "Pertemuan" }).getByRole("row")).toHaveCount(17);
  await page.getByRole("link", { name: "Kembali ke daftar kelas" }).click();
  await page.getByRole("button", { name: /^Hapus .*kelas UJI/ }).click();
  await confirm.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByRole("link", { name: /kelas UJI/ })).toHaveCount(0);

  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Tambah mahasiswa" }).click();
  await dialog.getByLabel("Nama lengkap").fill("Uji Coba Orang");
  await dialog.getByLabel("Nomor (NIM atau NIDN)").fill("UJI-0001");
  await dialog.getByLabel("Tahun masuk").fill("2026");
  await dialog.getByLabel("Program studi").selectOption({ index: 1 });
  await dialog.getByRole("button", { name: "Tambah mahasiswa" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("searchbox").fill("uji-0001");
  await page.keyboard.press("Enter");
  await expect(page.getByText("1 orang")).toBeVisible();
  await page.getByRole("button", { name: "Hapus Uji Coba Orang" }).click();
  await confirm.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByText("Tidak ada yang cocok")).toBeVisible();

  await page.goto("/admin/calendar?view=list");
  await page.getByRole("button", { name: "Tambah tanggal" }).click();
  await dialog.getByLabel("Jenis").selectOption({ label: "Hari libur" });
  await dialog.getByLabel("Nama (Indonesia)").fill("Libur Uji");
  await dialog.getByLabel("Mulai").fill("2026-12-28");
  await dialog.getByLabel("Selesai").fill("2026-12-27");
  await dialog.getByRole("button", { name: "Tambah tanggal" }).click();
  await expect(dialog.getByText("Tanggal selesai harus setelah")).toBeVisible();
  await dialog.getByLabel("Selesai").fill("2026-12-29");
  await dialog.getByRole("button", { name: "Tambah tanggal" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Libur Uji")).toBeVisible();
  await page.getByRole("button", { name: "Hapus Libur Uji" }).click();
  await confirm.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByText("Libur Uji")).toHaveCount(0);
  await context.close();
});

const PDF = Buffer.from("%PDF-1.4\nBerkas uji\n%%EOF\n");
const file = (name: string, content: Buffer | string = PDF) => ({
  name,
  mimeType: "application/octet-stream",
  buffer: Buffer.from(content),
});

test("materials, assignments, scores, and announcements reach only the right people", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "admin" | "parent") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [student, lecturer, admin, parent] = await Promise.all([
    open("student"),
    open("lecturer"),
    open("admin"),
    open("parent"),
  ]);
  const classIds = async (page: Page, role: string) => {
    await page.goto(`/${role}/classes`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Kelas/);
    const links = page.locator("main h2 a");
    await expect(links.first()).toBeVisible();
    return links.evaluateAll((all) => all.map((link) => link.getAttribute("href")!.split("/").at(-1)!));
  };
  const [taken, taught] = await Promise.all([classIds(student.page, "student"), classIds(lecturer.page, "lecturer")]);
  const shared = taught.find((id) => taken.includes(id))!;
  const other = taught.find((id) => !taken.includes(id))!;
  expect([shared, other].every(Boolean)).toBe(true);
  const dialog = lecturer.page.getByRole("dialog");

  await test.step("a file must really be what its name says", async () => {
    await lecturer.page.goto(`/lecturer/classes/${shared}`);
    await lecturer.page.getByRole("button", { name: "Tambah materi" }).click();
    await dialog.getByRole("button", { name: "Tambah materi" }).click();
    await expect(dialog.getByText("Tulis judul, paling banyak")).toBeVisible();
    await dialog.getByLabel("Judul").fill("Materi uji");
    await dialog.getByRole("button", { name: "Tambah materi" }).click();
    await expect(dialog.getByText("Pilih berkas dulu.")).toBeVisible();
    for (const wrong of [file("halaman.html"), file("palsu.pdf", "<script>alert(1)</script>")]) {
      await dialog.getByLabel("Berkas", { exact: true }).last().setInputFiles(wrong);
      await dialog.getByRole("button", { name: "Tambah materi" }).click();
      await expect(dialog.getByText("Jenis berkas ini tidak bisa dipakai")).toBeVisible();
    }
    await dialog.getByLabel("Berkas", { exact: true }).last().setInputFiles(file("asli.pdf"));
    await dialog.getByRole("button", { name: "Tambah materi" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(lecturer.page.getByRole("link", { name: /^Materi uji/ })).toBeVisible();
  });

  await test.step("the student gets a notification and opens the file", async () => {
    await student.page.goto("/student");
    await student.page.getByRole("link", { name: /^Notifikasi, \d+ belum dibaca/ }).click();
    await student.page.getByRole("link", { name: /^Materi baru di .*: Materi uji/ }).click();
    await student.page.waitForURL(new RegExp(`/student/classes/${shared}`));
    const link = student.page.getByRole("link", { name: /^Materi uji/ });
    const response = await student.context.request.get((await link.getAttribute("href"))!);
    expect(response.status()).toBe(200);
    expect((await response.body()).equals(PDF)).toBe(true);
    await expect(student.page.getByRole("button", { name: /Tambah materi|Ubah|Hapus/ })).toHaveCount(0);
  });

  await test.step("other classes, drafts, and visitors stay outside", async () => {
    await lecturer.page.goto(`/lecturer/classes/${other}`);
    const foreign = (await lecturer.page.locator("main a[href^='/api/files/']").last().getAttribute("href"))!;
    expect((await lecturer.context.request.get(foreign)).status()).toBe(200);
    for (const { context } of [student, parent]) {
      const response = await context.request.get(foreign, { maxRedirects: 0 });
      expect(response.status()).toBe(404);
      expect(await response.text()).not.toContain("http");
    }
    const visitor = await browser.newContext();
    expect((await visitor.request.get(foreign, { maxRedirects: 0 })).status()).toBe(401);
    await visitor.close();
    await student.page.goto(`/student/classes/${other}`);
    await expect(student.page.getByRole("navigation", { name: "Bagian kelas" })).toHaveCount(0);

    await lecturer.page.goto(`/lecturer/classes/${shared}`);
    const drafts = lecturer.page.getByRole("link").filter({ hasText: "Draf" });
    await expect(drafts).toHaveCount(1);
    const draft = (await drafts.getAttribute("href"))!;
    expect((await student.context.request.get(draft, { maxRedirects: 0 })).status()).toBe(404);
  });

  await test.step("the student hands in work and replaces it", async () => {
    await student.page.goto(`/student/classes/${shared}?tab=assignments`);
    await student.page.getByRole("listitem").filter({ hasText: "Tenggat hari ini" }).getByRole("link").click();
    const section = student.page.locator("main section");
    await section.getByRole("button", { name: "Kumpulkan Tugas" }).click();
    await expect(section.getByText("Pilih berkas dulu.")).toBeVisible();
    await section.getByLabel("Berkas").setInputFiles(file("tugas.pdf"));
    await section.getByRole("button", { name: "Kumpulkan Tugas" }).click();
    await expect(section.getByText("Terkumpul", { exact: true })).toBeVisible();

    const second = Buffer.from("%PDF-1.4\nVersi kedua\n");
    await section.getByLabel("Berkas").setInputFiles(file("tugas.pdf", second));
    await section.getByRole("button", { name: "Ganti berkas" }).click();
    await expect(section.getByText("Tugas terkumpul.")).toBeVisible();
    const href = (await section.getByRole("link", { name: "Buka berkas saya" }).getAttribute("href"))!;
    expect((await (await student.context.request.get(href)).body()).equals(second)).toBe(true);
    expect((await parent.context.request.get(href, { maxRedirects: 0 })).status()).toBe(404);
  });

  await test.step("work without a rubric takes one score from 0 to 100", async () => {
    await lecturer.page.goto(`/lecturer/classes/${shared}?tab=assignments`);
    await lecturer.page.getByRole("link", { name: /^Tugas 1/ }).click();
    await lecturer.page.getByRole("button", { name: "Ubah nilai Raka Pratama" }).click();
    const score = dialog.getByLabel("Nilai");
    const before = await score.inputValue();
    await score.fill("101");
    await dialog.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(dialog.getByText("Isi angka dari 0 sampai 100.")).toBeVisible();
    await score.fill(before);
    await dialog.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(dialog).toHaveCount(0);
  });

  await test.step("scores stay hidden until they are published", async () => {
    await lecturer.page.goto(`/lecturer/classes/${shared}?tab=assignments`);
    const waiting = lecturer.page.getByRole("listitem").filter({ hasText: /[1-9]\d* belum dinilai/ });
    // The one that is due today cannot be published yet, so take the older one.
    const link = waiting.getByRole("link").last();
    const href = (await link.getAttribute("href"))!;
    await link.click();
    await lecturer.page.getByRole("button", { name: "Beri nilai Raka Pratama" }).click();
    // This one has a rubric, so the score is the sum of the points.
    await dialog.getByLabel(/^Isi dan analisis/).fill("45");
    await dialog.getByLabel(/^Sumber/).fill("17,5");
    await dialog.getByLabel(/^Bahasa dan susunan/).fill("25");
    await dialog.getByLabel("Umpan balik").fill("Analisis sudah runtut");
    await dialog.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(dialog).toHaveCount(0);
    // Opened again at once, the dialog already has the saved values.
    await lecturer.page.getByRole("button", { name: "Ubah nilai Raka Pratama" }).click();
    await expect(dialog.getByLabel("Umpan balik")).toHaveValue("Analisis sudah runtut", { timeout: 500 });
    await dialog.getByRole("button", { name: "Batal" }).click();

    await student.page.goto(href.replace("/lecturer/", "/student/"));
    await expect(student.page.getByText("Nilai muncul di sini setelah")).toBeVisible();
    expect(await student.page.content()).not.toContain("Analisis sudah runtut");

    await lecturer.page.getByRole("button", { name: "Terbitkan nilai" }).click();
    await lecturer.page.getByRole("alertdialog").getByRole("button", { name: "Terbitkan nilai" }).click();
    await expect(lecturer.page.getByText(/^Nilai terbit /)).toBeVisible();

    await student.page.goto("/student/notifications");
    await student.page
      .getByRole("link", { name: /^Nilai .* sudah terbit/ })
      .first()
      .click();
    // The sum below the rubric, and the score itself.
    await expect(student.page.getByRole("listitem").filter({ hasText: "Sumber" })).toContainText("17,5 dari 20");
    await expect(student.page.getByText("87,5 dari 100")).toHaveCount(2);
    await expect(student.page.getByRole("definition").filter({ hasText: "87,5 dari 100" })).toBeVisible();
    await expect(student.page.getByText("Analisis sudah runtut")).toBeVisible();
    await expect(student.page.getByRole("button", { name: /Kumpulkan|Ganti/ })).toHaveCount(0);
  });

  await test.step("a lecturer creates and deletes an assignment", async () => {
    await lecturer.page.goto(`/lecturer/classes/${other}?tab=assignments`);
    await lecturer.page.getByRole("button", { name: "Buat tugas" }).click();
    await dialog.getByLabel("Judul").fill("Tugas uji");
    const due = await dialog.getByLabel("Tanggal tenggat").inputValue();
    expect(due).toBe(addDays(jakartaDate(new Date()), 7));
    await dialog.getByLabel("Tanggal tenggat").fill(addDays(jakartaDate(new Date()), -1));
    await dialog.getByRole("button", { name: "Buat tugas" }).click();
    await expect(dialog.getByText("Tenggat harus di masa depan.")).toBeVisible();
    await dialog.getByLabel("Tanggal tenggat").fill(due);
    await dialog.getByRole("button", { name: "Buat tugas" }).click();
    await expect(dialog).toHaveCount(0);
    await lecturer.page.getByRole("link", { name: "Tugas uji" }).click();
    await expect(lecturer.page.getByRole("heading", { level: 1 })).toHaveText("Tugas uji");
    await expect(lecturer.page.getByText(/^Tenggat .*23[.]59$/)).toBeVisible();
    await lecturer.page.getByRole("button", { name: "Hapus tugas" }).click();
    await lecturer.page.getByRole("alertdialog").getByRole("button", { name: "Hapus tugas" }).click();
    await lecturer.page.waitForURL(/tab=assignments/);
    await expect(lecturer.page.getByRole("link", { name: "Tugas uji" })).toHaveCount(0);
  });

  await test.step("an announcement for everyone reaches parents too", async () => {
    await admin.page.goto("/admin/announcements");
    await admin.page.getByRole("button", { name: "Tulis pengumuman" }).click();
    const form = admin.page.getByRole("dialog");
    await form.getByLabel("Untuk").selectOption({ label: "Satu kelas" });
    await form.getByLabel("Judul").fill("Pengumuman uji");
    await form.getByLabel("Isi").fill("Isi pengumuman uji");
    await form.getByRole("button", { name: "Kirim pengumuman" }).click();
    await expect(form.getByText("Pilih penerima pengumuman.")).toBeVisible();
    await form.getByLabel("Untuk").selectOption({ label: "Semua orang" });
    await form.getByRole("button", { name: "Kirim pengumuman" }).click();
    await expect(form).toHaveCount(0);

    await parent.page.goto("/parent");
    await expect(parent.page.getByRole("article").filter({ hasText: "Pengumuman uji" })).toBeVisible();
    await parent.page.goto("/parent/notifications");
    await expect(parent.page.getByRole("link", { name: /^Pengumuman: Pengumuman uji/ })).toBeVisible();
    await parent.page.getByRole("button", { name: "Tandai semua dibaca" }).click();
    await expect(parent.page.getByText("Semua sudah dibaca")).toBeVisible();

    await admin.page.getByRole("button", { name: "Hapus Pengumuman uji" }).click();
    await admin.page.getByRole("alertdialog").getByRole("button", { name: "Hapus pengumuman" }).click();
    await expect(admin.page.getByText("Isi pengumuman uji")).toHaveCount(0);
  });
  await Promise.all([student, lecturer, admin, parent].map(({ context }) => context.close()));
});

/** The camera sees whatever the test holds in front of it: smaller, tilted, and on a grey wall. */
async function fakeCamera(page: Page) {
  await page.addInitScript(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 });
    const context = canvas.getContext("2d")!;
    const state = window as unknown as { shownCode?: string };
    const wall = () => {
      context.fillStyle = "#6b7280";
      context.fillRect(0, 0, 1280, 720);
    };
    setInterval(() => {
      if (!state.shownCode) return wall();
      const image = new Image();
      // The wall and the code are drawn together, so no frame shows the wall alone.
      image.onload = () => {
        wall();
        context.save();
        context.translate(660, 350);
        context.rotate(0.12);
        context.fillStyle = "white";
        context.fillRect(-190, -190, 380, 380);
        context.drawImage(image, -190, -190, 380, 380);
        context.restore();
      };
      image.src = `data:image/svg+xml;base64,${btoa(state.shownCode)}`;
    }, 100);
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(15);
  });
}

async function scan(page: Page, code: string) {
  await page.goto("/student/scan");
  await expect(page.getByText("Arahkan kamera ke kode QR")).toBeVisible();
  await page.evaluate(
    (svg) => {
      (window as unknown as { shownCode?: string }).shownCode = svg;
    },
    encodeQR(code, "svg", { ecc: "medium" }).replace("<svg", '<svg width="600" height="600"'),
  );
}

test("a group forms, divides its work, and hands in once for everyone", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "parent") =>
    (await browser.newContext({ storageState: authFile(role) })).newPage();
  const [student, lecturer, parent] = await Promise.all([open("student"), open("lecturer"), open("parent")]);
  const dialog = student.getByRole("dialog");
  const title = "Proyek kelompok: Rancangan solusi";

  await student.goto("/student");
  const task = student.getByRole("listitem").filter({ hasText: title });
  await expect(task.getByText("Belum punya kelompok")).toBeVisible();
  const path = (await task.getByRole("link", { name: title }).getAttribute("href"))!;

  await test.step("a student joins, leaves, and starts a new group", async () => {
    await student.goto(path);
    await expect(student.getByRole("button", { name: "Kumpulkan Tugas" })).toHaveCount(0);
    // The first group is full.
    await expect(student.getByRole("button", { name: "Gabung ke Kelompok 1" })).toHaveCount(0);
    await student.getByRole("button", { name: "Gabung ke Kelompok 3" }).click();
    await expect(student.getByRole("heading", { name: "Kelompok 3" })).toBeVisible();
    await expect(student.getByRole("list", { name: "Anggota" }).getByText("Raka Pratama")).toBeVisible();
    await student.getByRole("button", { name: "Keluar dari kelompok" }).click();
    await student.getByRole("alertdialog").getByRole("button", { name: "Keluar dari kelompok" }).click();
    await expect(student.getByRole("heading", { name: "Anda belum punya kelompok" })).toBeVisible();
    await student.getByRole("button", { name: "Buat kelompok" }).click();
    await expect(student.getByRole("heading", { name: "Kelompok 4" })).toBeVisible();
  });

  await test.step("the group keeps a to-do list", async () => {
    await student.getByRole("link", { name: "Buka halaman kelompok" }).click();
    await expect(student.getByText("Belum ada tugas. Bagi pekerjaan")).toBeVisible();
    await student.getByRole("button", { name: "Tambah tugas" }).click();
    await dialog.getByRole("button", { name: "Tambah tugas" }).click();
    await expect(dialog.getByText("Tulis judul, paling banyak")).toBeVisible();
    await dialog.getByLabel("Tugas", { exact: true }).fill("Tulis pembuka");
    await dialog.getByLabel("Penanggung jawab").selectOption("Raka Pratama");
    await dialog.getByRole("button", { name: "Tambah tugas" }).click();
    await expect(dialog).toHaveCount(0);
    await student.getByRole("checkbox", { name: /^Tulis pembuka/ }).check();
    await expect(student.getByText("1 dari 1 selesai")).toBeVisible();
  });

  const lecturerPath = path.replace("/student/", "/lecturer/");
  await test.step("the lecturer places everyone else, and reads the list", async () => {
    await lecturer.goto(lecturerPath);
    await expect(lecturer.getByText(/^\d+ mahasiswa belum punya kelompok$/)).toBeVisible();
    await lecturer.getByRole("button", { name: "Bagikan otomatis" }).click();
    await lecturer.getByRole("alertdialog").getByRole("button", { name: "Bagikan otomatis" }).click();
    await expect(lecturer.getByText("Semua mahasiswa sudah punya kelompok.")).toBeVisible();
    await expect(lecturer.getByText(/^Kurang dari/)).toHaveCount(0);
    await lecturer.getByRole("link", { name: "Buka halaman Kelompok 4" }).click();
    await expect(lecturer.getByText("Tulis pembuka")).toBeVisible();
    await expect(lecturer.getByRole("checkbox")).toHaveCount(0);
    await expect(lecturer.getByRole("button", { name: /^Pindahkan / })).not.toHaveCount(0);
  });

  await test.step("other groups and parents stay outside", async () => {
    await lecturer.goto(lecturerPath);
    const other = (await lecturer.getByRole("link", { name: "Buka halaman Kelompok 1" }).getAttribute("href"))!;
    await student.goto(other.replace("/lecturer/", "/student/"));
    await expect(student.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(student.getByRole("heading", { name: /Kelompok 1|Daftar tugas/ })).toHaveCount(0);
    await parent.goto(path);
    await expect(parent).toHaveURL(/\/parent$/);
  });

  await test.step("one file counts for the group, and the score can differ for one person", async () => {
    await student.goto(path);
    // The page may have to load its scripts first, and forgets a file that comes before them.
    await expect(async () => {
      await student.getByLabel("Berkas").setInputFiles(file("proyek.pdf"));
      await expect(student.getByText("proyek.pdf")).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await student.getByRole("button", { name: "Kumpulkan Tugas" }).click();
    await expect(student.getByText(/^Dikumpulkan oleh Raka Pratama, /)).toBeVisible();
    await expect(student.getByRole("button", { name: "Keluar dari kelompok" })).toHaveCount(0);

    await lecturer.goto(lecturerPath);
    await lecturer.getByRole("button", { name: "Beri nilai Kelompok 4" }).click();
    const form = lecturer.getByRole("dialog");
    await form.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(form.getByText("Isi angka dari 0 sampai 100.")).toBeVisible();
    await form.getByLabel("Nilai kelompok").fill("82,5");
    await form.getByLabel("Umpan balik").fill("Pembagian kerja jelas");
    await form.getByLabel("Raka Pratama").fill("90");
    await form.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(form).toHaveCount(0);
    const row = lecturer.getByRole("row").filter({ hasText: "Kelompok 4" });
    await expect(row.getByText("82,5", { exact: true })).toBeVisible();
    await expect(row.getByText(/Raka Pratama \(90\)/)).toBeVisible();

    await student.reload();
    await expect(student.getByText("Nilai muncul di sini setelah")).toBeVisible();
    expect(await student.content()).not.toContain("Pembagian kerja jelas");
  });

  await test.step("the deadline is in the timetable", async () => {
    await student.goto(`/student/schedule?date=${addDays(jakartaDate(new Date()), 6)}`);
    const deadline = student.getByRole("link", { name: new RegExp(`^Tenggat 23[.]59 *${title}.*Terkumpul$`) });
    await expect(deadline).toHaveAttribute("href", path);
  });
  await Promise.all([student, lecturer, parent].map((page) => page.context().close()));
});

test("a course plan is copied and published, and a rubric adds up the score", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "parent") =>
    (await browser.newContext({ storageState: authFile(role) })).newPage();
  const [student, lecturer, parent] = await Promise.all([open("student"), open("lecturer"), open("parent")]);
  await lecturer.goto("/lecturer/classes");
  const links = lecturer.locator("main h2 a");
  await expect(links.first()).toBeVisible();
  // The first two are section A, with a published plan, and section B, without one.
  const [ownPath, otherPath] = (await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")!))) as [
    string,
    string,
  ];
  const pdf = async (page: Page, path: string) => {
    const response = await page.request.get(`/api/syllabus/${path.split("/").at(-1)}`);
    return { status: response.status(), type: response.headers()["content-type"] };
  };

  await test.step("a copy starts as a draft that only the lecturer sees", async () => {
    await lecturer.goto(`${otherPath}?tab=syllabus`);
    await expect(lecturer.getByText("Kelas ini belum punya RPS.")).toBeVisible();
    await lecturer.getByRole("button", { name: "Salin RPS" }).click();
    await expect(lecturer.getByText("Ini masih draf.")).toBeVisible();
    expect((await pdf(lecturer, otherPath)).status).toBe(200);
    expect((await pdf(student, otherPath)).status).toBe(404);
  });

  await test.step("it must be complete before students can read it", async () => {
    await lecturer.getByRole("link", { name: "Ubah RPS" }).click();
    await lecturer.getByLabel("Deskripsi").fill("");
    await lecturer.getByRole("group", { name: "Pertemuan 9", exact: true }).getByLabel("Topik").fill("");
    await lecturer.getByLabel("Terbitkan untuk mahasiswa").check();
    await lecturer.getByRole("button", { name: "Simpan RPS" }).click();
    await expect(lecturer.getByText("Belum bisa diterbitkan. Isi dulu: Deskripsi, topik pertemuan 9.")).toBeVisible();
    await lecturer.getByLabel("Deskripsi").fill("Belajar membuat aplikasi web.");
    await lecturer.getByRole("group", { name: "Pertemuan 9", exact: true }).getByLabel("Topik").fill("Topik uji RPS");
    await lecturer.getByRole("button", { name: "Simpan RPS" }).click();
    await expect(lecturer).toHaveURL(/tab=syllabus$/);
    await expect(lecturer.getByText("Belajar membuat aplikasi web.")).toBeVisible();
    await expect(lecturer.getByText("Ini masih draf.")).toHaveCount(0);

    // Also for a student who is not in this class, but not for parents.
    await student.goto(otherPath.replace("/lecturer/classes/", "/student/krs/"));
    await expect(student.getByRole("cell", { name: "Topik uji RPS" })).toBeVisible();
    expect(await pdf(student, otherPath)).toEqual({ status: 200, type: "application/pdf" });
    expect((await pdf(parent, otherPath)).status).toBe(404);
    await student.goto(`${ownPath.replace("/lecturer/", "/student/")}?tab=syllabus`);
    await expect(student.getByRole("heading", { name: "Rencana pertemuan" })).toBeVisible();
    await expect(student.getByRole("link", { name: "Ubah RPS" })).toHaveCount(0);
  });

  await test.step("a rubric needs 100 points, and students see it before they hand in", async () => {
    await lecturer.goto(`${ownPath}?tab=assignments`);
    await lecturer.getByRole("link", { name: "Proyek 2: Studi kasus kelompok" }).click();
    await lecturer.getByRole("button", { name: "Ubah rubrik" }).click();
    const dialog = lecturer.getByRole("dialog");
    await dialog.getByRole("button", { name: "Hapus kriteria 4" }).click();
    await expect(dialog.getByText("85 dari 100 poin")).toBeVisible();
    await dialog.getByRole("button", { name: "Simpan rubrik" }).click();
    await expect(dialog.getByText(/jumlahnya harus 100/)).toBeVisible();
    await dialog.getByRole("button", { name: "Tambah kriteria" }).click();
    await dialog.getByRole("group", { name: "Kriteria 4" }).getByLabel("Nama kriteria").fill("Keaslian");
    await dialog.getByRole("button", { name: "Simpan rubrik" }).click();
    await expect(dialog).toBeHidden();
    await expect(lecturer.getByText("Keaslian")).toBeVisible();
    await student.goto(new URL(lecturer.url()).pathname.replace("/lecturer/", "/student/"));
    await expect(student.getByRole("listitem").filter({ hasText: "Keaslian" })).toContainText("15 poin");
    await expect(student.getByRole("button", { name: "Ubah rubrik" })).toHaveCount(0);
  });

  await test.step("the score is the sum of the points", async () => {
    await lecturer.goto(`${ownPath}?tab=assignments`);
    await lecturer.getByRole("link", { name: "Tugas 2: Analisis studi kasus" }).click();
    await expect(lecturer.getByText("Rubrik tidak bisa diubah lagi karena sudah ada nilai.")).toBeVisible();
    const grade = lecturer.getByRole("button", { name: /^Beri nilai / }).first();
    const name = (await grade.getAttribute("aria-label"))!.replace("Beri nilai ", "");
    await grade.click();
    const dialog = lecturer.getByRole("dialog");
    await dialog.getByLabel(/^Isi dan analisis/).fill("51");
    await dialog.getByLabel(/^Sumber/).fill("15,5");
    await dialog.getByLabel(/^Bahasa dan susunan/).fill("20");
    await dialog.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(dialog.getByText("Isi poin setiap kriteria, dan jangan melebihi batasnya.")).toBeVisible();
    await dialog.getByLabel(/^Isi dan analisis/).fill("40");
    await expect(dialog.getByText("75,5 dari 100")).toBeVisible();
    await dialog.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(dialog).toBeHidden();
    await expect(lecturer.getByRole("row").filter({ hasText: name })).toContainText("75,5");
  });

  await test.step("students read their own points after publishing", async () => {
    await student.goto(`${ownPath.replace("/lecturer/", "/student/")}?tab=assignments`);
    await student.getByRole("link", { name: "Proyek 1: Presentasi konsep" }).click();
    await expect(student.getByRole("listitem").filter({ hasText: "Kerja kelompok" })).toContainText(/\d+ dari 25/);
  });
  await Promise.all([student, lecturer, parent].map((page) => page.context().close()));
});

test("the exam card, the KRS, a letter of introduction, and the class journal", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "parent" | "admin") =>
    (await browser.newContext({ storageState: authFile(role) })).newPage();
  const [student, lecturer, parent, admin] = await Promise.all([
    open("student"),
    open("lecturer"),
    open("parent"),
    open("admin"),
  ]);

  await test.step("the approved KRS is a PDF for the student, the dosen wali, and admins", async () => {
    await student.goto("/student/krs");
    const href = (await student.getByRole("link", { name: "Unduh KRS" }).getAttribute("href"))!;
    for (const page of [student, lecturer, admin]) {
      const pdf = await page.request.get(href);
      expect(pdf.headers()["content-type"]).toBe("application/pdf");
    }
    expect((await parent.request.get(href)).status()).toBe(404);
  });

  await test.step("the exam card belongs to the student who is signed in", async () => {
    await student.goto("/student/exams");
    for (const type of ["UTS", "UAS"]) {
      const href = (await student.getByRole("link", { name: `Unduh kartu ${type}` }).getAttribute("href"))!;
      const pdf = await student.request.get(href);
      expect(pdf.headers()["content-type"]).toBe("application/pdf");
      expect(pdf.headers()["content-disposition"]).toContain(`semesta-${type.toLowerCase()}-`);
      for (const page of [lecturer, parent, admin]) expect((await page.request.get(href)).status()).toBe(404);
    }
  });

  await test.step("a letter of introduction names the place", async () => {
    await student.goto("/student/services");
    await student.getByRole("button", { name: "Minta surat penelitian" }).click();
    const dialog = student.getByRole("dialog");
    await dialog.getByLabel("Judul dan data").fill("Wawancara untuk skripsi");
    await dialog.getByRole("button", { name: "Minta surat penelitian" }).click();
    await expect(dialog.getByText("Tulis nama tempat dan kotanya.")).toBeVisible();
    await dialog.getByLabel("Ditujukan kepada").fill("Klinik Uji");
    await dialog.getByLabel("Kota").fill("Malang");
    await dialog.getByRole("button", { name: "Minta surat penelitian" }).click();
    await expect(dialog).toBeHidden();
    await expect(student.getByText("Klinik Uji, Malang")).toBeVisible();

    await admin.goto("/admin/services");
    const request = admin.getByRole("listitem").filter({ hasText: "Klinik Uji, Malang" });
    await request.getByRole("button", { name: /^Setujui: / }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Setujui" }).click();
    await expect(admin.getByRole("dialog")).toBeHidden();
    await student.reload();
    const letter = student.getByRole("listitem").filter({ hasText: "Klinik Uji, Malang" });
    const href = (await letter.getByRole("link", { name: "Unduh surat" }).getAttribute("href"))!;
    const pdf = await student.request.get(href);
    const code = pdf.headers()["content-disposition"]!.match(/letter-([a-z0-9]{12})\.pdf/)![1]!;
    await student.goto(`/verify/${code}`);
    await expect(student.getByText("Surat pengantar penelitian")).toBeVisible();
    await expect(student.getByText("Klinik Uji")).toBeVisible();
  });

  await test.step("the lecturer writes the missing class journal, and the admin sees it", async () => {
    await lecturer.goto("/lecturer/classes");
    const path = (await lecturer.locator("main h2 a").first().getAttribute("href"))!;
    await lecturer.goto(`${path}?tab=attendance`);
    const row = lecturer.getByRole("row").filter({ hasText: "Belum ada" });
    await expect(row).toHaveCount(1);
    await row.getByRole("link").click();
    await lecturer.getByRole("button", { name: "Tulis berita acara" }).click();
    const dialog = lecturer.getByRole("dialog");
    await expect(dialog.getByLabel("Yang diajarkan")).not.toHaveValue("");
    await dialog.getByLabel("Yang diajarkan").fill("Tiga soal latihan selesai dibahas");
    await dialog.getByRole("button", { name: "Simpan berita acara" }).click();
    await expect(dialog).toBeHidden();
    await expect(lecturer.getByText("Tiga soal latihan selesai dibahas")).toBeVisible();
    await expect(lecturer.getByRole("button", { name: "Ubah berita acara" })).toBeVisible();

    await admin.goto("/admin/journals");
    await expect(admin.getByText("3 pertemuan yang sudah selesai belum punya berita acara.")).toBeVisible();
    // Admins read it, without a button to change it.
    const session = new URL(lecturer.url()).pathname.split("/").at(-1);
    await admin.goto(`/admin/classes/${path.split("/").at(-1)}/learning/attendance/${session}`);
    await expect(admin.getByText("Tiga soal latihan selesai dibahas")).toBeVisible();
    await expect(admin.getByRole("button", { name: /berita acara/ })).toHaveCount(0);
  });
  await Promise.all([student, lecturer, parent, admin].map((page) => page.context().close()));
});

test("the degree planner warns, calculates, and is read by the dosen wali", async ({ browser }) => {
  const [studentContext, lecturerContext] = await Promise.all([
    browser.newContext({ storageState: authFile("student") }),
    browser.newContext({ storageState: authFile("lecturer") }),
  ]);
  const [student, lecturer] = await Promise.all([studentContext.newPage(), lecturerContext.newPage()]);

  await student.goto("/student/plan");
  await expect(student.getByRole("heading", { level: 1 })).toHaveText("Rencana Kuliah");
  await expect(student.getByText(/^Biasanya hanya ditawarkan di semester/).first()).toBeVisible();
  await expect(
    student.getByText(/^Prasyarat belum lulus sebelum semester ini: Pembelajaran Mesin/).first(),
  ).toBeVisible();
  await expect(student.getByText("2 mata kuliah", { exact: true })).toBeVisible();

  // Taking the prerequisite in time removes the warning about it.
  await student.getByLabel("Semester untuk Pembelajaran Mesin").selectOption("6");
  await expect(student.getByText(/Pembelajaran Mesin\.$/)).toHaveCount(0);

  await student
    .getByLabel("Tambah mata kuliah ke semester 7")
    .selectOption({ label: "IF705 Kapita Selekta Informatika (3 SKS)" });
  await student.getByRole("region", { name: "Semester 7" }).getByRole("button", { name: "Tambah" }).click();
  await expect(student.getByText("1 mata kuliah", { exact: true })).toBeVisible();
  const grade = student.getByLabel("Nilai perkiraan Kapita Selekta Informatika");
  await grade.selectOption("A");
  await expect(student.getByRole("region", { name: "Semester 7" }).getByText(/^IPS 4,00, IPK/)).toBeVisible();
  await expect(student.getByText("Rencana tersimpan")).toBeVisible();
  await student.reload();
  await expect(grade).toHaveValue("A");

  // The dosen wali reads the same plan and can change nothing.
  await lecturer.goto("/lecturer/guidance");
  await lecturer.getByRole("link", { name: "Buka KRS Raka Pratama" }).click();
  await lecturer.getByRole("link", { name: "Buka rencana kuliah" }).click();
  await expect(lecturer.getByRole("heading", { level: 1 })).toHaveText("Rencana kuliah Raka Pratama");
  await expect(lecturer.getByRole("heading", { name: "Kapita Selekta Informatika" })).toBeVisible();
  await expect(lecturer.locator("main select")).toHaveCount(0);
  await Promise.all([studentContext.close(), lecturerContext.close()]);
});

test("letters, appeals, consultations, and the student card go all the way", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "parent" | "admin") =>
    (await browser.newContext({ storageState: authFile(role) })).newPage();
  const [student, lecturer, parent, admin] = await Promise.all([
    open("student"),
    open("lecturer"),
    open("parent"),
    open("admin"),
  ]);
  const visitor = await (await browser.newContext({ locale: "id-ID" })).newPage();
  const NAME = "Raka Pratama";

  await test.step("a letter is asked for, issued, and checked by anyone", async () => {
    await student.goto("/student/services");
    await expect(student.getByText("Cuti tidak bisa diajukan karena KRS semester ini")).toBeVisible();
    // The other letters have a section of their own.
    const section = student.locator("section").filter({
      has: student.getByRole("heading", { name: "Surat keterangan aktif" }),
    });
    const links = section.getByRole("link", { name: "Unduh surat" });
    await expect(links).toHaveCount(1);
    await student.getByRole("button", { name: "Minta surat", exact: true }).click();
    const dialog = student.getByRole("dialog");
    await dialog.getByRole("button", { name: "Minta surat", exact: true }).click();
    await expect(dialog.getByText("Tulis keperluan atau alasannya.")).toBeVisible();
    await dialog.getByLabel("Keperluan").fill("Uji surat");
    await dialog.getByRole("button", { name: "Minta surat", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(student.getByText("Permintaan Anda sebelumnya masih menunggu keputusan.")).toBeVisible();

    await admin.goto("/admin/services");
    await admin.getByRole("button", { name: `Setujui: ${NAME}` }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Setujui" }).click();
    await expect(admin.getByRole("dialog")).toBeHidden();
    await expect(admin.getByRole("button", { name: `Setujui: ${NAME}` })).toHaveCount(0);

    await student.reload();
    await expect(links).toHaveCount(2);
    const href = (await links.first().getAttribute("href"))!;
    const pdf = await student.request.get(href);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    for (const page of [lecturer, parent]) expect((await page.request.get(href)).status()).toBe(404);
    expect((await visitor.request.get(href)).status()).toBe(401);
    const code = pdf.headers()["content-disposition"]!.match(/letter-([a-z0-9]{12})\.pdf/)![1]!;
    await visitor.goto(`/verify/${code}`);
    await expect(visitor.getByRole("heading", { name: "Surat ini terdaftar" })).toBeVisible();
    await expect(visitor.getByText(NAME)).toBeVisible();
    await expect(visitor.getByText("Uji surat")).toHaveCount(0);
    expect(await layoutProblems(visitor)).toEqual([]);
  });

  await test.step("cuti goes from the dosen wali to the admin", async () => {
    await lecturer.goto("/lecturer/services");
    const approve = lecturer.getByRole("button", { name: /^Setujui: / });
    const name = (await approve.getAttribute("aria-label"))!.replace("Setujui: ", "");
    await approve.click();
    await lecturer.getByRole("dialog").getByRole("button", { name: "Setujui" }).click();
    await expect(lecturer.getByRole("dialog")).toBeHidden();
    await expect(approve).toHaveCount(0);
    await admin.reload();
    await admin.getByRole("button", { name: `Setujui: ${name}` }).click();
    const dialog = admin.getByRole("dialog");
    await expect(dialog.getByLabel("Alasan di Status Kuliah")).toHaveValue("Permohonan cuti disetujui");
    await dialog.getByRole("button", { name: "Setujui" }).click();
    await expect(dialog).toBeHidden();
    await admin.goto(`/admin/status?q=${encodeURIComponent(name)}`);
    await expect(admin.getByRole("row").filter({ hasText: name })).toContainText("Cuti");
  });

  await test.step("an appeal changes the grade after the lecturer and the admin", async () => {
    await student.goto("/student/services");
    await student.getByRole("button", { name: /^Ajukan banding: / }).click();
    const reason = student.getByRole("dialog");
    await reason.getByLabel("Alasan banding").fill("Soal nomor 4 belum dinilai");
    await reason.getByRole("button", { name: "Ajukan banding" }).click();
    await expect(student.getByText("Menunggu dosen", { exact: true })).toBeVisible();

    await lecturer.goto("/lecturer/services");
    await lecturer.getByRole("button", { name: `Usulkan koreksi untuk ${NAME}` }).click();
    const correction = lecturer.getByRole("dialog");
    for (const part of ["Tugas", "UTS", "UAS"]) await correction.getByLabel(part, { exact: true }).fill("100");
    await expect(correction.getByRole("status")).toContainText(/menjadi A \(100\)/);
    await correction.getByLabel("Penjelasan untuk mahasiswa").fill("Benar, sudah dihitung ulang");
    await correction.getByRole("button", { name: "Kirim ke admin" }).click();
    await expect(correction).toBeHidden();
    await student.reload();
    await expect(student.getByText("Koreksi menunggu admin")).toBeVisible();
    await expect(student.getByText("Benar, sudah dihitung ulang")).toHaveCount(0);

    await admin.goto("/admin/services");
    await admin.getByRole("button", { name: `Sahkan koreksi ${NAME}` }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Sahkan koreksi" }).click();
    await expect(admin.getByRole("dialog")).toBeHidden();
    await expect(admin.getByRole("button", { name: `Sahkan koreksi ${NAME}` })).toHaveCount(0);
    await student.reload();
    await expect(student.getByText("Nilai diubah")).toBeVisible();
    await expect(student.getByText("Benar, sudah dihitung ulang")).toBeVisible();
    await admin.goto("/admin/history?view=grades");
    await expect(admin.getByText("Benar, sudah dihitung ulang")).toBeVisible();
  });

  await test.step("a consultation is opened, booked, and cancelled with a reason", async () => {
    await lecturer.goto("/lecturer/consultations");
    await lecturer.getByRole("button", { name: "Buka waktu konsultasi" }).click();
    const slots = lecturer.getByRole("dialog");
    const date = addDays(jakartaDate(new Date()), 40);
    await slots.getByLabel("Tanggal").fill(date);
    // Before every class, so it is always free.
    await slots.getByLabel("Mulai").fill("05:30");
    await slots.getByLabel("Jumlah waktu").selectOption("2");
    await slots.getByRole("button", { name: "Buka waktu konsultasi" }).click();
    await expect(slots.getByText("Tulis nama ruangan.")).toBeVisible();
    await slots.getByLabel("Ruangan").fill("Ruang uji");
    await slots.getByRole("button", { name: "Buka waktu konsultasi" }).click();
    await expect(slots).toBeHidden();

    await student.goto("/student/consultations");
    await student.getByRole("button", { name: /^Pesan .*05[.:]30/ }).click();
    const booking = student.getByRole("dialog");
    await booking.getByLabel("Topik").fill("Topik uji konsultasi");
    await booking.getByRole("button", { name: "Pesan waktu ini" }).click();
    await expect(student.getByRole("heading", { name: "Jadwal Anda" })).toBeVisible();
    // One at a time.
    await expect(student.getByRole("button", { name: /^Pesan / })).toHaveCount(0);
    await student.goto(`/student/schedule?view=day&date=${date}`);
    await expect(student.getByRole("link", { name: /^Konsultasi dengan / })).toBeVisible();
    await parent.goto(`/parent/schedule?view=day&date=${date}`);
    await expect(parent.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(parent.getByText("Topik uji konsultasi")).toHaveCount(0);

    await lecturer.reload();
    const slot = lecturer.getByRole("listitem").filter({ hasText: "Topik uji konsultasi" });
    await slot.getByRole("button", { name: /^Batalkan / }).click();
    const cancel = lecturer.getByRole("dialog");
    await cancel.getByLabel("Alasan").fill("Rapat mendadak");
    await cancel.getByRole("button", { name: "Batalkan", exact: true }).click();
    await expect(cancel).toBeHidden();
    await student.goto("/student/consultations");
    await expect(student.getByText("Alasan pembatalan: Rapat mendadak")).toBeVisible();
    await expect(student.getByRole("button", { name: /^Pesan / }).first()).toBeVisible();
  });

  await test.step("the student card opens a page that stops working, and cannot be edited", async () => {
    await student.goto("/student/profile");
    await expect(student.getByRole("article", { name: "Kartu mahasiswa" })).toContainText(NAME);
    await student.getByRole("button", { name: "Tampilkan kode QR" }).click();
    await expect(student.getByRole("img", { name: "Kode QR kartu mahasiswa" })).toBeVisible();
    const { address } = (await (await student.request.get("/api/card")).json()) as { address: string };
    expect((await lecturer.request.get("/api/card")).status()).toBe(403);
    expect((await visitor.request.get("/api/card")).status()).toBe(401);

    await visitor.goto(address);
    await expect(visitor.getByRole("heading", { name: "Kartu ini berlaku" })).toBeVisible();
    await expect(visitor.getByText(NAME)).toBeVisible();
    await expect(visitor.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
    expect(await layoutProblems(visitor)).toEqual([]);

    const [studentId, , signature] = address.split("/").at(-1)!.split(".") as [string, string, string];
    const old = createCardCode(studentId, new Date(Date.now() - 6 * 60_000), process.env.ATTENDANCE_QR_SECRET!);
    await visitor.goto(`/card/${old.code}`);
    await expect(visitor.getByRole("heading", { name: "Kode ini sudah kedaluwarsa" })).toBeVisible();
    // An old card with a newer time.
    const now = createCardCode(studentId, new Date(), "another-secret").code.split(".")[1];
    await visitor.goto(`/card/${studentId}.${now}.${signature.split("").reverse().join("")}`);
    await expect(visitor.getByRole("heading", { name: "Kartu ini tidak dikenal" })).toBeVisible();
    for (const text of [NAME, "Informatika"]) await expect(visitor.getByText(text)).toHaveCount(0);
  });

  await test.step("class lists show the study program, and the NIM only to the lecturer", async () => {
    await lecturer.goto("/lecturer/classes");
    const path = (await lecturer.locator("main h2 a").first().getAttribute("href"))!;
    await lecturer.goto(`${path}?tab=people`);
    const row = (page: Page) => page.getByRole("row").filter({ hasText: NAME });
    await expect(row(lecturer)).toContainText("Informatika");
    await expect(row(lecturer)).toContainText(/\d{7}/);
    await student.goto(`${path.replace("/lecturer/", "/student/")}?tab=people`);
    await expect(row(student)).toContainText("Informatika");
    await expect(row(student)).not.toContainText(/\d{7}/);
  });
  await Promise.all([student, lecturer, parent, admin, visitor].map((page) => page.context().close()));
});

test("people discuss and write to each other, and the owner can stop it", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "parent" | "owner") =>
    (await browser.newContext({ storageState: authFile(role) })).newPage();
  const [student, lecturer, parent, owner] = await Promise.all([
    open("student"),
    open("lecturer"),
    open("parent"),
    open("owner"),
  ]);
  const title = "Apakah tugas boleh ditulis tangan?";

  // The question that waits for the lecturer leads to the class.
  await lecturer.goto("/lecturer/classes");
  const classPath = (await lecturer.locator("main h2 a").first().getAttribute("href"))!;
  const studentClass = classPath.replace("/lecturer/", "/student/");

  await test.step("a question appears for the lecturer without loading the page again", async () => {
    await lecturer.goto(`${classPath}?tab=discussion`);
    await expect(lecturer.getByRole("link", { name: "Apakah presentasi kelompok dilakukan di kelas?" })).toBeVisible();
    await student.goto(`${studentClass}?tab=discussion`);
    await student.getByRole("button", { name: "Ajukan pertanyaan" }).click();
    const dialog = student.getByRole("dialog");
    await dialog.getByRole("button", { name: "Kirim pertanyaan" }).click();
    await expect(dialog.getByText("Tulis judul, paling banyak")).toBeVisible();
    await dialog.getByLabel("Judul pertanyaan").fill(title);
    await dialog.getByRole("button", { name: "Kirim pertanyaan" }).click();
    await expect(dialog.getByText("Tulis isinya dulu.")).toBeVisible();
    await dialog.getByLabel("Penjelasan").fill("Contohnya di https://example.com/contoh <b>tebal</b>");
    await dialog.getByRole("button", { name: "Kirim pertanyaan" }).click();
    await expect(dialog).toHaveCount(0);
    await student.getByRole("link", { name: title }).click();
    // What people write is plain text.
    await expect(student.getByText("https://example.com/contoh <b>tebal</b>")).toBeVisible();
    await expect(student.locator("main a[href*='example.com']")).toHaveCount(0);
    await lecturer.getByRole("link", { name: title }).click();
  });

  await test.step("an answer appears for the student, who marks it as the best one", async () => {
    await expect(lecturer.getByRole("button", { name: /^Pilih jawaban/ })).toHaveCount(0);
    await lecturer.getByLabel("Jawaban Anda").fill("Boleh, asal terbaca.");
    await lecturer.getByRole("button", { name: "Kirim jawaban" }).click();
    await expect(lecturer.getByLabel("Jawaban Anda")).toHaveValue("");
    await expect(student.getByText("Boleh, asal terbaca.")).toBeVisible();
    // A student deletes only their own posts.
    await expect(student.getByRole("button", { name: /^Hapus jawaban/ })).toHaveCount(0);
    await student.getByRole("button", { name: /^Pilih jawaban/ }).click();
    await expect(student.getByText("Jawaban terbaik", { exact: true })).toBeVisible();
    await expect(lecturer.getByText("Jawaban terbaik", { exact: true })).toBeVisible();
  });

  let groupPath = "";
  await test.step("a group writes, and the lecturer only reads", async () => {
    await student.goto(`${studentClass}?tab=assignments`);
    await student.getByRole("link", { name: "Proyek 2: Studi kasus kelompok" }).click();
    await student.getByRole("link", { name: "Buka halaman kelompok" }).click();
    const box = student.getByLabel("Tulis ke kelompok");
    await box.fill("Baris satu");
    await box.press("Shift+Enter");
    await box.pressSequentially("Baris dua");
    await box.press("Enter");
    await expect(box).toHaveValue("");
    const thread = student.getByRole("log", { name: "Diskusi kelompok" });
    await expect(thread.getByText("Baris satu\nBaris dua")).toBeVisible();
    groupPath = new URL(student.url()).pathname;
    await lecturer.goto(groupPath.replace("/student/", "/lecturer/"));
    await expect(lecturer.getByText("Hanya anggota kelompok yang bisa menulis di sini.")).toBeVisible();
    await expect(lecturer.getByText("Baris satu\nBaris dua")).toBeVisible();
    await expect(lecturer.getByRole("textbox")).toHaveCount(0);
    await lecturer
      .getByRole("button", { name: /^Hapus kiriman Raka Pratama/ })
      .last()
      .click();
    await lecturer.getByRole("alertdialog").getByRole("button", { name: "Hapus kiriman" }).click();
    await expect(student.getByText("Baris satu\nBaris dua")).toHaveCount(0);
  });

  const words = `Pesan uji ${Date.now()}`;
  await test.step("a message arrives, is read, and gets a reply", async () => {
    await lecturer.goto("/lecturer/messages");
    await student.goto("/student/messages");
    await expect(student.getByText("pengunjung lain memakai akun yang sama")).toBeVisible();
    await student.getByRole("link", { name: "Tulis pesan baru" }).click();
    await student.getByLabel("Cari nama").fill("sari wulan");
    await student.getByRole("link", { name: /^Dr. Sari Wulandari/ }).click();
    await student.getByLabel("Tulis pesan").fill(words);
    await student.getByRole("button", { name: "Kirim pesan" }).click();
    await expect(student.getByRole("log").getByText(words)).toBeVisible();

    const row = lecturer.getByRole("link", { name: /^Raka Pratama/ });
    await expect(row.getByText(words)).toBeVisible();
    await expect(row.getByText(/^\d+ baru$/)).toBeVisible();
    await row.click();
    await lecturer.getByLabel("Tulis pesan").fill("Sudah saya baca.");
    await lecturer.getByLabel("Tulis pesan").press("Enter");
    await expect(student.getByRole("log").getByText("Sudah saya baca.")).toBeVisible();
    await lecturer.goto("/lecturer/messages");
    await expect(row.getByText(/^\d+ baru$/)).toHaveCount(0);
    // The notification has the name, never the text.
    await lecturer.goto("/lecturer/notifications");
    await expect(lecturer.getByText("Pesan baru dari Raka Pratama.").first()).toBeVisible();
    await expect(lecturer.getByText(words)).toHaveCount(0);
  });

  await test.step("parents and admins have no way in", async () => {
    const talk = new URL(student.url()).pathname;
    const classId = classPath.split("/").at(-1);
    for (const [page, home] of [
      [parent, "/parent"],
      [owner, "/admin"],
    ] as const) {
      for (const path of [talk, groupPath, `${studentClass}?tab=discussion`, "/lecturer/messages"]) {
        await page.goto(path);
        await expect(page).toHaveURL(new RegExp(`${home}$`));
      }
      for (const path of [`class/${classId}`, "inbox/all"]) {
        expect((await page.request.get(`/api/live/${path}`)).status()).toBe(403);
      }
    }
    await owner.goto(`/admin/classes/${classId}/learning?tab=discussion`);
    await expect(owner.getByRole("link", { name: "Materi", exact: true })).toBeVisible();
    await expect(owner.getByRole("link", { name: "Diskusi", exact: true })).toHaveCount(0);
    expect(await owner.content()).not.toContain(title);
  });

  await test.step("the owner stops all posting, and allows it again", async () => {
    await lecturer.goto("/lecturer/messages");
    await lecturer.getByRole("link", { name: /^Raka Pratama/ }).click();
    await lecturer.getByLabel("Tulis pesan").fill("Terlambat");
    await owner.goto("/admin/demo");
    await owner.getByRole("button", { name: "Hentikan semua kiriman" }).click();
    try {
      await expect(owner.getByText("Semua kiriman sedang dihentikan.")).toBeVisible();
      // A page that was already open is refused by the server, and keeps the text.
      await lecturer.getByRole("button", { name: "Kirim pesan" }).click();
      await expect(lecturer.getByText(/^Pemilik sedang menghentikan semua kiriman/)).toBeVisible();
      await expect(lecturer.getByLabel("Tulis pesan")).toHaveValue("Terlambat");
      await student.reload();
      await expect(student.getByText(/^Pemilik sedang menghentikan semua kiriman/)).toBeVisible();
      await expect(student.getByLabel("Tulis pesan")).toHaveCount(0);
      await expect(student.getByText(words).last()).toBeVisible();
    } finally {
      await owner.getByRole("button", { name: "Izinkan kiriman lagi" }).click();
      await expect(owner.getByText("Semua orang bisa menulis.")).toBeVisible();
    }
    await lecturer.getByRole("button", { name: "Kirim pesan" }).click();
    await expect(lecturer.getByRole("log").getByText("Terlambat")).toBeVisible();
  });

  await test.step("deleting a question takes its answers along", async () => {
    await student.goto(`${studentClass}?tab=discussion`);
    await student.getByRole("link", { name: title }).click();
    await student.getByRole("button", { name: "Hapus pertanyaan" }).click();
    await student.getByRole("alertdialog").getByRole("button", { name: "Hapus pertanyaan" }).click();
    await expect(student).toHaveURL(/tab=discussion$/);
    await expect(student.getByRole("link", { name: title })).toHaveCount(0);
  });
  await Promise.all([student, lecturer, parent, owner].map((page) => page.context().close()));
});

test("students check in with the QR code on the lecturer's screen, and with no other code", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "admin") => {
    const context = await browser.newContext({ storageState: authFile(role), permissions: ["camera"] });
    return { context, page: await context.newPage() };
  };
  const [student, lecturer, admin] = await Promise.all([open("student"), open("lecturer"), open("admin")]);
  await fakeCamera(student.page);
  const secret = process.env.ATTENDANCE_QR_SECRET!;
  const answer = student.page.locator("main").getByRole("alert");
  const qr = lecturer.page.getByRole("img", { name: /^Kode QR presensi/ });
  let liveUrl = "";
  let sessionId = "";

  await test.step("before attendance opens, nothing can be scanned", async () => {
    await lecturer.page.goto("/lecturer");
    await lecturer.page.getByRole("button", { name: "Mulai Kelas Sekarang" }).click();
    await expect(lecturer.page.getByText(/Ruang Demo, sampai/)).toBeVisible({ timeout: 15_000 });
    await lecturer.page.reload();
    const link = lecturer.page.getByRole("article").filter({ hasText: "LIVE" }).getByRole("link").first();
    sessionId = (await link.getAttribute("href"))!.match(/[0-9a-f-]{36}/)![0];
    await scan(student.page, createCode("attendance", sessionId, new Date(), secret).code);
    await expect(answer).toContainText("belum dibuka");
  });

  await test.step("the code on the screen works, and the name appears at once", async () => {
    const card = lecturer.page.getByRole("article").filter({ hasText: "LIVE" });
    await card.getByRole("button", { name: "Mulai Presensi" }).click();
    await expect(qr).toBeVisible();
    liveUrl = lecturer.page.url();
    const first = (await qr.getAttribute("data-code"))!;
    await expect(qr).not.toHaveAttribute("data-code", first, { timeout: 12_000 });

    await scan(student.page, (await qr.getAttribute("data-code"))!);
    await expect(answer.getByRole("heading", { name: "Hadir", exact: true })).toBeVisible();
    const screen = lecturer.page.getByRole("dialog");
    await expect(screen.getByText(/^1 dari \d+ sudah hadir$/)).toBeVisible();
    await expect(screen.getByRole("listitem").filter({ hasText: "Raka Pratama" })).toContainText("Hadir");
  });

  await test.step("scanning again changes nothing, and the simulated scan uses the same check", async () => {
    await student.page.goto("/student/scan");
    await student.page.getByRole("button", { name: "Simulasikan Scan" }).click();
    await expect(answer).toContainText("sudah tercatat sebelumnya");
  });

  await test.step("old, edited, and other codes are refused", async () => {
    const taken = await student.context.request.get("/student/classes");
    const takenHtml = await taken.text();
    await lecturer.page.goto("/lecturer/classes");
    const taught = await lecturer.page
      .locator("main h2 a")
      .evaluateAll((all) => all.map((link) => link.getAttribute("href")!.split("/").at(-1)!));
    const other = taught.find((id) => !takenHtml.includes(id))!;
    await lecturer.page.goto(`/lecturer/classes/${other}?tab=attendance`);
    const foreign = (await lecturer.page
      .getByRole("table", { name: "Presensi per pertemuan" })
      .getByRole("link")
      .first()
      .getAttribute("href"))!
      .split("/")
      .at(-1)!;

    const { code } = createCode("attendance", sessionId, new Date(), secret);
    const parts = code.split(".");
    const cases = [
      {
        code: createCode("attendance", sessionId, new Date(Date.now() - 20_000), secret).code,
        says: "Kode sudah berganti",
      },
      { code: [parts[0], foreign, parts[2], parts[3]].join("."), says: "bukan kode presensi yang sah" },
      { code: createCode("attendance", sessionId, new Date(), "tebakan").code, says: "bukan kode presensi yang sah" },
      { code: "https://example.com", says: "bukan kode presensi yang sah" },
    ];
    for (const { code: wrong, says } of cases) {
      await scan(student.page, wrong);
      await expect(answer).toContainText(says);
    }
    await scan(student.page, createCode("attendance", foreign, new Date(), secret).code);
    await expect(answer).toContainText("tidak terdaftar di kelas ini");
  });

  await test.step("only the lecturer of the class gets codes", async () => {
    const path = `/api/attendance/${sessionId}`;
    const answered = await lecturer.context.request.get(path);
    expect(answered.status()).toBe(200);
    expect((await answered.json()).codes).toHaveLength(2);
    for (const { context } of [student, admin]) {
      const refused = await context.request.get(path);
      expect(refused.status()).toBe(403);
      expect(await refused.text()).not.toContain("SEMESTA1");
    }
    const visitor = await browser.newContext();
    expect((await visitor.request.get(path)).status()).toBe(401);
    await visitor.close();
  });

  await test.step("the QR screen fits every size without scrolling sideways", async () => {
    await lecturer.page.goto(liveUrl);
    for (const [width, height] of [
      [360, 800],
      [800, 360],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ] as const) {
      await lecturer.page.setViewportSize({ width, height });
      await expect(qr).toBeInViewport({ ratio: 0.99 });
      await expect.poll(() => layoutProblems(lecturer.page), { message: `${width}x${height}` }).toEqual([]);
    }
  });

  await test.step("closing marks the others absent, and the lecturer corrects one", async () => {
    await lecturer.page.getByRole("button", { name: "Tutup presensi" }).click();
    const confirm = lecturer.page.getByRole("alertdialog");
    const without = confirm.getByText(/^\d+ mahasiswa tanpa status/);
    await expect(without).toBeVisible();
    const left = Number.parseInt((await without.textContent())!, 10);
    expect(left).toBeGreaterThan(0);
    await confirm.getByRole("button", { name: "Tutup presensi" }).click();
    await expect(lecturer.page.getByText(/^Presensi ditutup/)).toBeVisible();
    const row = (name: string) => lecturer.page.getByRole("row").filter({ hasText: name });
    await expect(lecturer.page.getByRole("row").filter({ hasText: "Alpa" })).toHaveCount(left);
    await expect(row("Raka Pratama")).toContainText("Hadir");

    await scan(student.page, createCode("attendance", sessionId, new Date(), secret).code);
    await expect(answer).toContainText("sudah ditutup");

    await lecturer.page.getByRole("button", { name: "Perbaiki status Raka Pratama" }).click();
    const dialog = lecturer.page.getByRole("dialog");
    await dialog.getByLabel("Status").selectOption({ label: "Terlambat" });
    await dialog.getByRole("button", { name: "Simpan status" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row("Raka Pratama")).toContainText("Terlambat");
  });

  await test.step("an admin needs a reason", async () => {
    const page = admin.page;
    await page.goto(liveUrl.replace(/\/lecturer\/classes\/([^/]+)\//, "/admin/classes/$1/learning/"));
    await page.getByRole("button", { name: "Perbaiki status Raka Pratama" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Status").selectOption({ label: "Alpa" });
    await dialog.getByRole("button", { name: "Simpan status" }).click();
    await expect(dialog.getByText("Tulis alasan, paling banyak 300 huruf.")).toBeVisible();
    await dialog.getByLabel("Alasan").fill("Koreksi uji");
    await dialog.getByRole("button", { name: "Simpan status" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("row").filter({ hasText: "Raka Pratama" })).toContainText("Alpa");
    await expect(page.getByRole("button", { name: /Mulai Presensi|Tutup presensi|Buka lagi/ })).toHaveCount(0);
  });

  await test.step("leave is refused with a note, asked again, and approved", async () => {
    const tab = `${new URL(liveUrl).pathname.replace("/lecturer/", "/student/").replace(/\/attendance\/.*/, "")}?tab=attendance`;
    const page = student.page;
    const row = page.getByRole("row").filter({ hasText: "Pertemuan 1:" });
    const dialog = page.getByRole("dialog");
    await page.goto(tab);
    await expect(page.getByRole("heading", { name: "Sisa 2 kali alpa" })).toBeVisible();

    const ask = async (reason: string) => {
      await row.getByRole("button", { name: /^Ajukan izin/ }).click();
      await dialog.getByLabel("Alasan").fill(reason);
      await dialog.getByLabel("Surat").setInputFiles(file("surat.pdf"));
      await dialog.getByRole("button", { name: "Kirim permohonan" }).click();
      await expect(dialog).toHaveCount(0, { timeout: 15_000 });
      await expect(row).toContainText("Menunggu");
    };
    await row.getByRole("button", { name: /^Ajukan izin/ }).click();
    await dialog.getByRole("button", { name: "Kirim permohonan" }).click();
    await expect(dialog.getByText("Tulis alasan, paling banyak 1000 huruf.")).toBeVisible();
    await dialog.getByLabel("Alasan").fill("Sakit");
    await dialog.getByRole("button", { name: "Kirim permohonan" }).click();
    await expect(dialog.getByText("Pilih berkas dulu.")).toBeVisible();
    await dialog.getByRole("button", { name: "Batal" }).click();
    await ask("Sakit uji pertama");
    const letter = (await row.getByRole("link", { name: "Buka surat" }).getAttribute("href"))!;
    expect((await (await student.context.request.get(letter)).body()).equals(PDF)).toBe(true);

    const review = async (action: "Setujui" | "Tolak", reason: string, note?: string) => {
      await lecturer.page.goto("/lecturer");
      await lecturer.page.getByRole("link", { name: "Periksa permohonan" }).click();
      const item = lecturer.page.getByRole("listitem").filter({ hasText: reason });
      const href = (await item.getByRole("link", { name: /^Buka surat/ }).getAttribute("href"))!;
      expect((await lecturer.context.request.get(href)).status()).toBe(200);
      await item.getByRole("button", { name: `${action} izin Raka Pratama` }).click();
      const confirm = lecturer.page.getByRole("alertdialog");
      if (note) {
        await confirm.getByRole("button", { name: `${action} izin` }).click();
        await expect(confirm.getByText("Tulis alasan penolakan")).toBeVisible();
        await confirm.getByLabel("Catatan untuk mahasiswa").fill(note);
      }
      await confirm.getByRole("button", { name: `${action} izin` }).click();
      await expect(confirm).toHaveCount(0);
      await expect(item).toContainText(action === "Setujui" ? "Izin disetujui" : "Izin ditolak");
    };
    await review("Tolak", "Sakit uji pertama", "Surat tidak terbaca");
    await page.goto("/student/notifications");
    await page.getByRole("link", { name: /^Izin Anda untuk .* ditolak. Catatan: Surat tidak terbaca/ }).click();
    await expect(row).toContainText("Surat tidak terbaca");
    await ask("Sakit uji kedua");
    await review("Setujui", "Sakit uji kedua");
    await page.goto(tab);
    await expect(row.getByText("Izin", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sisa 3 kali alpa" })).toBeVisible();
  });
  await Promise.all([student, lecturer, admin].map(({ context }) => context.close()));
});

test("an event fills up, people check in, and a certificate can be checked by anyone", async ({ browser }) => {
  // Five people and an event from start to end. A fresh server also builds each page on its first visit.
  test.setTimeout(150_000);
  const open = async (role: "student" | "finalStudent" | "lecturer" | "admin") => {
    const context = await browser.newContext({ storageState: authFile(role), permissions: ["camera"] });
    return { context, page: await context.newPage() };
  };
  const [student, other, lecturer, admin, visitor] = await Promise.all([
    open("student"),
    open("finalStudent"),
    open("lecturer"),
    open("admin"),
    browser.newContext({ storageState: { cookies: [], origins: [] } }),
  ]);
  await fakeCamera(student.page);
  const title = "Acara uji panitia";
  const dialog = admin.page.getByRole("dialog");
  // Check-in opens an hour before the start, so an event in a few minutes is open already.
  const now = Date.now();
  const clock = (moment: number) =>
    new Date(moment).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
  const date = jakartaDate(new Date(now));
  const midnight = atJakarta(addDays(date, 1), "00:00").getTime();
  const start = Math.min(now + 30 * 60_000, midnight - 10 * 60_000);
  let eventId = "";

  await test.step("an admin adds an event with a poster", async () => {
    await admin.page.goto("/admin/events");
    await admin.page.getByRole("button", { name: "Tambah acara" }).click();
    const save = dialog.getByRole("button", { name: "Tambah acara" });
    await save.click();
    await expect(dialog.getByText("Tulis nama acara, paling banyak 150 huruf.")).toBeVisible();
    await dialog.getByLabel("Nama acara").fill(title);
    await dialog.getByLabel("Jenis").selectOption({ label: "Workshop" });
    await dialog.getByLabel("Pembicara").fill("Pembicara Uji");
    await dialog.getByLabel("Tempat", { exact: true }).fill("Ruang Uji");
    await dialog.getByLabel("Tanggal", { exact: true }).fill(date);
    await dialog.getByLabel("Mulai", { exact: true }).fill(clock(start));
    await dialog.getByLabel("Selesai", { exact: true }).fill(clock(Math.min(start + 60 * 60_000, midnight - 60_000)));
    await dialog.getByLabel("Pendaftaran ditutup tanggal").fill(date);
    await dialog.getByLabel("Pukul").fill(clock(start));
    await dialog.getByLabel("Jumlah tempat").fill("1");
    await dialog.getByLabel("Penjelasan").fill("Baris pertama\n\nBaris kedua");
    await dialog.getByLabel("Poster").setInputFiles(file("bukan-gambar.png"));
    await save.click();
    await expect(dialog.getByText("Poster harus berupa gambar PNG atau JPG.")).toBeVisible();
    await dialog.getByLabel("Poster").setInputFiles("src/lib/demo/posters/workshop-ui.jpg");
    await save.click();
    await expect(dialog).toHaveCount(0, { timeout: 15_000 });
    const link = admin.page.getByRole("link", { name: title });
    eventId = (await link.getAttribute("href"))!.split("/").at(-1)!;
    await link.click();
    await expect(admin.page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const poster = admin.page.locator("main img").first();
    await expect.poll(() => poster.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  });

  await test.step("the last place goes to one person, and more places let the next one in", async () => {
    await student.page.goto("/student/events");
    await student.page.getByRole("link", { name: title }).click();
    await student.page.getByRole("button", { name: "Daftar acara" }).click();
    await expect(student.page.getByText("Check-in sedang dibuka.")).toBeVisible();

    await lecturer.page.goto(`/lecturer/events/${eventId}`);
    await expect(lecturer.page.getByText("Penuh", { exact: true })).toBeVisible();
    await expect(lecturer.page.getByRole("button", { name: "Daftar acara" })).toHaveCount(0);

    await admin.page.getByRole("button", { name: "Ubah acara" }).click();
    await dialog.getByLabel("Jumlah tempat").fill("5");
    await dialog.getByLabel("Tempat", { exact: true }).fill("Ruang Uji Baru");
    await dialog.getByRole("button", { name: "Simpan acara" }).click();
    await expect(dialog).toHaveCount(0);
    await student.page.goto("/student/notifications");
    await student.page.getByRole("link", { name: /^Acara Acara uji panitia berubah: .* di Ruang Uji Baru/ }).click();
    await expect(student.page).toHaveURL(new RegExp(`/student/events/${eventId}$`));

    await lecturer.page.reload();
    await lecturer.page.getByRole("button", { name: "Daftar acara" }).click();
    await expect(lecturer.page.getByText("Check-in sedang dibuka.")).toBeVisible();
    await lecturer.page.goto("/lecturer");
    await expect(lecturer.page.getByRole("heading", { name: title })).toBeVisible();
  });

  await test.step("only admins get the codes", async () => {
    const path = `/api/events/${eventId}`;
    expect((await (await admin.context.request.get(path)).json()).codes).toHaveLength(2);
    for (const { context } of [student, lecturer]) {
      const refused = await context.request.get(path);
      expect(refused.status()).toBe(403);
      expect(await refused.text()).not.toContain("SEMESTA1");
    }
    expect((await visitor.request.get(path)).status()).toBe(401);
  });

  await test.step("the code on the screen checks people in, and only people with a place", async () => {
    await admin.page.getByRole("button", { name: "Tampilkan QR check-in" }).click();
    const screen = admin.page.getByRole("dialog");
    const qr = admin.page.getByRole("img", { name: /^Kode QR presensi/ });
    await expect(qr).toBeVisible();
    await scan(student.page, (await qr.getAttribute("data-code"))!);
    const answer = student.page.locator("main").getByRole("alert");
    await expect(answer.getByRole("heading", { name: "Hadir", exact: true })).toBeVisible();
    await expect(answer).toContainText(title);
    await expect(screen.getByText("1 dari 2 sudah hadir")).toBeVisible();
    await expect(screen.getByRole("listitem").filter({ hasText: "Raka Pratama" })).toBeVisible();

    const secret = process.env.ATTENDANCE_QR_SECRET!;
    await scan(student.page, createCode("event", eventId, new Date(Date.now() - 20_000), secret).code);
    await expect(answer).toContainText("Kode sudah berganti");
    await scan(student.page, createCode("event", eventId, new Date(), "tebakan").code);
    await expect(answer).toContainText("bukan kode presensi yang sah");

    await lecturer.page.goto(`/lecturer/events/${eventId}`);
    await lecturer.page.getByRole("link", { name: "Scan kode check-in" }).click();
    await lecturer.page.getByRole("button", { name: "Simulasikan Scan" }).click();
    await expect(lecturer.page.getByRole("heading", { name: "Hadir", exact: true })).toBeVisible();
    await expect(screen.getByText("2 dari 2 sudah hadir")).toBeVisible();

    await other.page.goto(`/student/scan?event=${eventId}`);
    await other.page.getByRole("button", { name: "Simulasikan Scan" }).click();
    await expect(other.page.getByText("Anda tidak terdaftar di acara ini.")).toBeVisible();

    for (const [width, height] of [
      [360, 800],
      [800, 360],
      [768, 1024],
      [1440, 900],
    ] as const) {
      await admin.page.setViewportSize({ width, height });
      await expect(qr).toBeInViewport({ ratio: 0.99 });
      await expect.poll(() => layoutProblems(admin.page), { message: `${width}x${height}` }).toEqual([]);
    }
  });

  await test.step("an admin corrects the list, and an event that people came to stays", async () => {
    await admin.page.getByRole("button", { name: "Lihat daftar" }).click();
    await expect(admin.page.getByText("2 dari 2 sudah hadir")).toBeVisible();
    await expect(admin.page.getByRole("button", { name: "Hapus acara" })).toHaveCount(0);
    await admin.page.getByRole("button", { name: /^Batalkan kehadiran Raka Pratama/ }).click();
    await expect(admin.page.getByText("1 dari 2 sudah hadir")).toBeVisible();
    await admin.page.getByRole("button", { name: "Tandai Raka Pratama hadir" }).click();
    await expect(admin.page.getByText("2 dari 2 sudah hadir")).toBeVisible();
    // The certificate comes when the event is over.
    await student.page.goto(`/student/events/${eventId}`);
    await expect(student.page.getByText(/Sertifikat bisa diunduh setelah acara selesai/)).toBeVisible();
    await expect(student.page.getByRole("link", { name: "Unduh sertifikat" })).toHaveCount(0);
  });

  await test.step("a certificate opens for its owner and admins, and anyone can check its code", async () => {
    await student.page.goto("/student/events?view=past");
    await student.page.getByRole("link", { name: "Keamanan Siber untuk Semua" }).click();
    const href = (await student.page.getByRole("link", { name: "Unduh sertifikat" }).getAttribute("href"))!;
    let code = "";
    for (const { context } of [student, admin]) {
      const pdf = await context.request.get(href);
      expect(pdf.status()).toBe(200);
      expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
      code = pdf.headers()["content-disposition"]!.match(/certificate-([a-z0-9]{12})\.pdf/)![1]!;
    }
    for (const { context } of [other, lecturer]) expect((await context.request.get(href)).status()).toBe(404);
    expect((await visitor.request.get(href)).status()).toBe(401);

    const page = await visitor.newPage();
    await page.goto("/verify");
    await page.getByLabel("Kode verifikasi").fill("bukan kode");
    await page.getByRole("button", { name: "Periksa kode" }).click();
    await expect(page.getByText(/^Kode terdiri dari 12 huruf dan angka/)).toBeVisible();
    await page.getByLabel("Kode verifikasi").fill(code.replace(/(.{4})(?=.)/g, "$1-"));
    await page.getByRole("button", { name: "Periksa kode" }).click();
    await expect(page.getByRole("heading", { name: "Sertifikat ini terdaftar" })).toBeVisible();
    await expect(page.getByText("Raka Pratama")).toBeVisible();
    await expect(page.getByText("Keamanan Siber untuk Semua")).toBeVisible();
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
    expect(await layoutProblems(page)).toEqual([]);
    await page.goto("/verify/222222222222");
    await expect(page.getByRole("heading", { name: "Kode ini tidak ditemukan" })).toBeVisible();
  });

  await test.step("an event that is called off disappears, and people hear about it", async () => {
    await student.page.goto("/student/events");
    await student.page.getByRole("link", { name: "Kecerdasan Buatan di Tempat Kerja" }).click();
    await student.page.getByRole("button", { name: "Daftar acara" }).click();
    await expect(student.page.getByText("Anda punya tempat.")).toBeVisible();
    await student.page.getByRole("button", { name: "Batalkan pendaftaran" }).click();
    await student.page.getByRole("dialog").getByRole("button", { name: "Batalkan pendaftaran" }).click();
    await expect(student.page.getByRole("button", { name: "Daftar acara" })).toBeVisible();
    await student.page.getByRole("button", { name: "Daftar acara" }).click();
    await expect(student.page.getByText("Anda punya tempat.")).toBeVisible();

    await admin.page.goto("/admin/events");
    await admin.page.getByRole("link", { name: "Kecerdasan Buatan di Tempat Kerja" }).click();
    await admin.page.getByRole("button", { name: "Hapus acara" }).click();
    await expect(dialog.getByText(/^42 peserta mendapat kabar/)).toBeVisible();
    await dialog.getByRole("button", { name: "Hapus acara" }).click();
    await expect(admin.page).toHaveURL(/\/admin\/events$/);
    await student.page.goto("/student/notifications");
    await expect(
      student.page.getByRole("link", { name: "Acara Kecerdasan Buatan di Tempat Kerja dibatalkan." }),
    ).toBeVisible();
  });
  await Promise.all([student, other, lecturer, admin].map(({ context }) => context.close()));
  await visitor.close();
});

test("a KHS opens after the evaluation, and the lecturer reads only averages", async ({ browser }) => {
  test.slow();
  const open = async (role: "student" | "lecturer" | "admin" | "parent") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [student, lecturer, admin, parent] = await Promise.all([
    open("student"),
    open("lecturer"),
    open("admin"),
    open("parent"),
  ]);
  const { page } = student;
  await page.goto("/student");
  await expect(page.getByText(/^1 kelas menunggu evaluasi Anda/)).toBeVisible();
  await page.getByRole("link", { name: "Isi evaluasi" }).click();
  await expect(page.getByText(/^KHS semester ini terbuka setelah/)).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);

  // Asking for the file directly does not go around the rule. A parent is never held back.
  const semester = await page.getByRole("combobox", { name: "Pilih semester" }).inputValue();
  await page.goto("/student/grades?view=transcript");
  const transcript = (await page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href"))!;
  const khs = `${transcript.replace("/transcript", "/khs")}?semester=${semester}`;
  const refused = await page.request.get(khs);
  expect(refused.status()).toBe(403);
  expect(await refused.json()).toEqual({ code: "evaluation_needed" });
  expect((await parent.page.request.get(khs)).status()).toBe(200);

  await lecturer.page.goto("/lecturer/evaluations");
  const answered = lecturer.page.getByText(/^\d+ dari \d+ mahasiswa menjawab\.$/);
  const before = (await answered.allTextContents()).reduce((sum, text) => sum + parseInt(text), 0);

  await page.goto("/student/grades");
  await page.getByRole("button", { name: /^Isi evaluasi / }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Kirim evaluasi" }).click();
  await expect(dialog.getByText("Jawab kelima pertanyaan")).toBeVisible();
  await dialog.getByRole("button", { name: "Tutup" }).click();
  await evaluateNext(page);
  await expect(page.getByRole("article")).toBeVisible();
  expect((await page.request.get(khs)).status()).toBe(200);
  await page.goto("/student");
  await expect(page.getByText(/menunggu evaluasi Anda/)).toHaveCount(0);

  await lecturer.page.reload();
  await expect(answered.first()).toBeVisible();
  const after = (await answered.allTextContents()).reduce((sum, text) => sum + parseInt(text), 0);
  expect(after).toBe(before + 1);
  await expect(lecturer.page.getByText("Raka")).toHaveCount(0);

  await admin.page.goto("/admin/evaluations");
  await admin.page.locator("main td a").first().click();
  await expect(admin.page.getByRole("link", { name: "Kembali ke daftar evaluasi" })).toBeVisible();
  await expect(admin.page.getByText(/mahasiswa menjawab\.$/)).toBeVisible();
  await Promise.all([student, lecturer, admin, parent].map(({ context }) => context.close()));
});

test("final grades are entered, published, and reopened, and only the right people see them", async ({ browser }) => {
  test.slow();
  const open = async (role: "lecturer" | "student" | "admin" | "parent") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [lecturer, student, admin, parent] = await Promise.all([
    open("lecturer"),
    open("student"),
    open("admin"),
    open("parent"),
  ]);
  const teacher = lecturer.page;
  await teacher.goto("/lecturer/classes");
  const link = teacher.locator("main h2 a").first();
  const course = (await link.textContent())!.trim();
  const classId = (await link.getAttribute("href"))!.split("/").at(-1)!;
  const book = `/lecturer/classes/${classId}?tab=grades`;

  await test.step("the weights must total 100%", async () => {
    await teacher.goto(book);
    await teacher.getByRole("button", { name: "Ubah bobot" }).click();
    const dialog = teacher.getByRole("dialog");
    await dialog.getByLabel("Tugas").fill("40");
    await expect(dialog.getByText("Jumlah: 110%. Harus 100%.")).toBeVisible();
    await dialog.getByRole("button", { name: "Simpan bobot" }).click();
    await expect(dialog.getByText("Jumlah bobot harus 100%.", { exact: true })).toBeVisible();
    await dialog.getByLabel("UAS").fill("30");
    await dialog.getByRole("button", { name: "Simpan bobot" }).click();
    await expect(dialog).toBeHidden();
    await expect(teacher.getByText("Bobot: tugas 40%, UTS 30%, UAS 30%.")).toBeVisible();
  });

  const publish = async () => {
    await teacher.getByRole("button", { name: "Terbitkan nilai akhir" }).click();
    const dialog = teacher.getByRole("alertdialog");
    await expect(dialog.getByText("UAS kelas ini belum berlangsung")).toBeVisible();
    await dialog.getByRole("button", { name: "Terbitkan nilai akhir" }).click();
    return dialog;
  };

  await test.step("empty and impossible scores are refused", async () => {
    const dialog = await publish();
    await expect(dialog.getByText("Masih ada nilai yang kosong")).toBeVisible();
    await dialog.getByRole("button", { name: "Batal" }).click();
    const first = teacher.getByRole("textbox").first();
    await first.fill("101");
    await teacher.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(teacher.getByText("Isi angka dari 0 sampai 100.")).toBeVisible();
  });

  await test.step("saved scores stay hidden until they are published", async () => {
    for (const [part, score] of [
      ["Tugas", "90"],
      ["UTS", "82,5"],
      ["UAS", "70"],
    ] as const) {
      for (const field of await teacher.getByRole("textbox", { name: new RegExp(`^${part} `) }).all()) {
        await field.fill(score);
      }
    }
    // 90 x 40% + 82.5 x 30% + 70 x 30%
    await expect(teacher.getByText("81,75").first()).toBeVisible();
    await expect(teacher.getByRole("button", { name: "Terbitkan nilai akhir" })).toBeDisabled();
    await teacher.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(teacher.getByText("Nilai tersimpan.")).toBeVisible();
    await student.page.goto(`/student/classes/${classId}?tab=grades`);
    await expect(student.page.getByText("Nilai akhir muncul di sini")).toBeVisible();
    await expect(student.page.getByText("81,75")).toHaveCount(0);
  });

  await test.step("publishing locks the grades and shows them to the student", async () => {
    const dialog = await publish();
    await expect(dialog).toBeHidden();
    await expect(teacher.getByText(/^Nilai terbit .* dan terkunci\.$/)).toBeVisible();
    await expect(teacher.getByRole("textbox")).toHaveCount(0);
    await student.page.goto(`/student/classes/${classId}?tab=grades`);
    await expect(student.page.getByText("A-", { exact: true })).toBeVisible();
    // The class of this semester waits for an evaluation too, now that its grades are out.
    await student.page.goto("/student/grades");
    await expect(student.page.getByText(/^KHS semester ini terbuka setelah/)).toBeVisible();
    expect(await evaluateNext(student.page)).toBe(course);
    await expect(student.page.getByRole("article").getByRole("cell", { name: course })).toBeVisible();
    await student.page.goto("/student/notifications");
    await expect(student.page.getByText(`Nilai akhir ${course} kelas A sudah terbit.`)).toBeVisible();
    await teacher.goto(`/lecturer/classes/${classId}?tab=analytics`);
    await expect(teacher.getByRole("table", { name: "Sebaran nilai akhir" })).toBeVisible();
  });

  await test.step("only an admin reopens them, with a reason", async () => {
    await admin.page.goto(`/admin/classes/${classId}/learning?tab=grades`);
    await expect(admin.page.getByRole("textbox")).toHaveCount(0);
    await admin.page.getByRole("button", { name: "Buka nilai lagi" }).click();
    const dialog = admin.page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Buka nilai lagi" }).click();
    await expect(dialog.getByText("Tulis alasan")).toBeVisible();
    await dialog.getByLabel("Alasan").fill("Satu nilai UTS keliru");
    await dialog.getByRole("button", { name: "Buka nilai lagi" }).click();
    await expect(dialog).toBeHidden();
    await student.page.goto(`/student/classes/${classId}?tab=grades`);
    await expect(student.page.getByText("Nilai akhir muncul di sini")).toBeVisible();
    await teacher.goto("/lecturer/notifications");
    await expect(teacher.getByText("Alasan: Satu nilai UTS keliru")).toBeVisible();
    await teacher.goto(book);
    await expect(teacher.getByRole("textbox").first()).toHaveValue("90");
    await admin.page.goto("/admin/history?view=grades");
    const first = admin.page.getByRole("table").getByRole("row").nth(1);
    await expect(first).toContainText("Nilai dibuka lagi");
    await expect(first).toContainText("Alasan: Satu nilai UTS keliru");
    await expect(first).toContainText(course);
  });

  await test.step("analytics help the lecturer, and stay hidden from students and parents", async () => {
    await teacher.goto(`/lecturer/classes/${classId}?tab=analytics`);
    const send = teacher.getByRole("button", { name: /^Kirim pesan ke / }).first();
    const name = (await send.getAttribute("aria-label"))!;
    const sendAgain = async () => {
      await teacher.getByRole("button", { name }).click();
      await teacher.getByRole("dialog").getByRole("button", { name: "Kirim pesan" }).click();
    };
    await sendAgain();
    await expect(teacher.getByText("Pesan terkirim")).toBeVisible();
    await teacher.reload();
    await sendAgain();
    await expect(teacher.getByText("Anda sudah mengirim pesan")).toBeVisible();

    const file = `/api/classes/${classId}/analytics`;
    const csv = await teacher.request.get(file);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(await csv.text()).toContain("Nama,NIM,Alpa");
    for (const { page } of [student, parent]) expect((await page.request.get(file)).status()).toBe(404);
    await student.page.goto(`/student/classes/${classId}?tab=analytics`);
    await expect(student.page.getByRole("link", { name: "Analitik" })).toHaveCount(0);
    await expect(student.page.getByText("Perlu Perhatian")).toHaveCount(0);
  });

  await test.step("an admin gives out seats for the UAS", async () => {
    await student.page.goto("/student/exams");
    const finals = student.page.getByRole("table", { name: "Ujian Akhir Semester (UAS)" });
    await expect(finals.getByText("Belum dibagikan").first()).toBeVisible();
    await admin.page.goto("/admin/exams?type=uas");
    await admin.page.getByRole("button", { name: "Bagikan nomor kursi" }).click();
    await expect(admin.page.getByText(/^\d+ kursi dibagikan\.$/)).toBeVisible();
    await admin.page.getByRole("button", { name: "Bagikan nomor kursi" }).click();
    await expect(admin.page.getByText("Semua mahasiswa sudah punya kursi.")).toBeVisible();
    await student.page.reload();
    await expect(finals.getByRole("cell", { name: /^\d+$/ }).first()).toBeVisible();
    await expect(finals.getByText("Belum dibagikan")).toHaveCount(0);
    await student.page.goto("/student/notifications");
    await expect(student.page.getByText("Nomor kursi Anda untuk UAS sudah ada.")).toBeVisible();
  });

  await test.step("an advisor sees who has a low IPS, and the record behind it", async () => {
    await teacher.goto("/lecturer/guidance");
    await expect(teacher.getByRole("heading", { name: "Mahasiswa dengan IPS di bawah 2,00" })).toBeVisible();
    await teacher.locator("main a[href$='/grades']").first().click();
    await expect(teacher.getByRole("heading", { level: 1, name: /^Nilai / })).toBeVisible();
    await expect(teacher.getByRole("heading", { name: "IPS di bawah 2,00" })).toBeVisible();
    await expect(teacher.getByRole("heading", { name: "Belum lulus" })).toBeVisible();
    expect(await layoutProblems(teacher)).toEqual([]);
  });
  await Promise.all([lecturer, student, admin, parent].map(({ context }) => context.close()));
});

test("a thesis goes from the title to the grade", async ({ browser }) => {
  test.slow();
  const open = async (role: "lecturer" | "finalStudent" | "student" | "admin") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [lecturer, writer, student, admin] = await Promise.all([
    open("lecturer"),
    open("finalStudent"),
    open("student"),
    open("admin"),
  ]);
  const teacher = lecturer.page;
  const office = admin.page;
  /** Opens a thesis from the list by its title. The titles come from the demo generator. */
  const openThesis = async (page: Page, role: "lecturer" | "admin", title: string) => {
    await page.goto(`/${role}/thesis`);
    await page.getByRole("row").filter({ hasText: title }).getByRole("link").click();
    await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  };
  const press = (page: Page, name: string) => page.locator("main").getByRole("button", { name }).first().click();
  const send = async (page: Page, name: string) => {
    await page.getByRole("dialog").getByRole("button", { name }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  };

  await test.step("a student without the requirements sees which ones are missing", async () => {
    await student.page.goto("/student/thesis");
    await expect(student.page.getByRole("heading", { name: "Syarat skripsi" })).toBeVisible();
    await expect(student.page.getByText(/dari 120 SKS lulus/)).toBeVisible();
    await expect(student.page.getByRole("link", { name: "Buka KRS" })).toHaveCount(0);
  });

  await test.step("the supervisor confirms today's meeting", async () => {
    await teacher.goto("/lecturer");
    await expect(teacher.getByText(/skripsi menunggu tindakan Anda/)).toBeVisible();
    await openThesis(teacher, "lecturer", "Prediksi Kelulusan Tepat Waktu dengan Random Forest");
    await press(teacher, "Konfirmasi bimbingan");
    await send(teacher, "Konfirmasi bimbingan");
    await expect(teacher.getByText("Menunggu konfirmasi")).toHaveCount(0);
    await writer.page.goto("/student/notifications");
    await expect(writer.page.getByText("Catatan bimbingan Anda dikonfirmasi.").first()).toBeVisible();
  });

  await test.step("the student logs a meeting with a draft, and changes it when it comes back", async () => {
    const page = writer.page;
    await page.goto("/student/thesis");
    await press(page, "Catat bimbingan");
    const dialog = page.getByRole("dialog");
    // Today is already there.
    await dialog.getByLabel("Catatan", { exact: true }).fill("Membahas bab empat");
    await dialog.getByRole("button", { name: "Catat bimbingan" }).click();
    await expect(dialog.getByText("Bimbingan dengan dosen ini pada tanggal itu sudah dicatat.")).toBeVisible();
    await dialog.getByLabel("Tanggal bimbingan").fill(addDays(jakartaDate(new Date()), -1));
    await dialog.getByLabel("Draf (opsional)").setInputFiles(file("bab-empat.pdf"));
    await send(page, "Catat bimbingan");
    const entry = page.getByRole("listitem").filter({ hasText: "Membahas bab empat" });
    await expect(entry.getByText("Menunggu konfirmasi")).toBeVisible();
    const draft = (await entry.getByRole("link", { name: /Buka draf/ }).getAttribute("href"))!;
    for (const [context, status] of [
      [writer.context, 200],
      [lecturer.context, 200],
      [student.context, 404],
    ] as const) {
      expect((await context.request.get(draft)).status()).toBe(status);
    }

    await teacher.reload();
    await press(teacher, "Minta perbaikan");
    await teacher.getByRole("dialog").getByRole("button", { name: "Minta perbaikan" }).click();
    await expect(teacher.getByRole("dialog").getByText("Tulis catatan agar mahasiswa tahu")).toBeVisible();
    await teacher.getByRole("dialog").getByLabel("Catatan untuk mahasiswa").fill("Tulis juga hasilnya");
    await send(teacher, "Minta perbaikan");

    await page.reload();
    await expect(page.getByText("Tanggapan pembimbing: Tulis juga hasilnya")).toBeVisible();
    await press(page, "Ubah catatan");
    await dialog.getByLabel("Catatan", { exact: true }).fill("Membahas bab empat, hasilnya 82%");
    await send(page, "Kirim lagi");
    await expect(page.getByText("Membahas bab empat, hasilnya 82%")).toBeVisible();
  });

  await test.step("the coordinator approves a title with two different supervisors", async () => {
    await openThesis(teacher, "lecturer", "Visualisasi Data Kualitas Udara Kota untuk Warga");
    await press(teacher, "Setujui judul");
    const dialog = teacher.getByRole("dialog");
    const first = await dialog.getByLabel("Pembimbing pertama").inputValue();
    await dialog.getByLabel("Pembimbing kedua").selectOption(first);
    await dialog.getByRole("button", { name: "Setujui judul" }).click();
    await expect(dialog.getByText("Dua pembimbing harus dosen yang berbeda.")).toBeVisible();
    await dialog.getByLabel("Pembimbing kedua").selectOption({ label: "Dr. Sari Wulandari" });
    await send(teacher, "Setujui judul");
    await expect(teacher.getByText("Belum ada bimbingan yang dicatat.")).toBeVisible();
  });

  await test.step("an admin plans a sidang only when the panel is free", async () => {
    await openThesis(office, "admin", "Rekomendasi Buku Perpustakaan dengan Collaborative Filtering");
    // The demo lecturer examines this one.
    await press(office, "Ubah jadwal sidang");
    const planned = office.getByRole("dialog");
    const date = await planned.getByLabel("Tanggal").inputValue();
    const from = await planned.getByLabel("Jam mulai").inputValue();
    const to = await planned.getByLabel("Jam selesai").inputValue();
    await planned.getByRole("button", { name: "Batal" }).click();

    await openThesis(office, "admin", "Sistem Peringatan Dini Banjir dengan Sensor Berdaya Rendah");
    await press(office, "Jadwalkan sidang");
    const dialog = office.getByRole("dialog");
    await dialog.getByLabel("Tanggal").fill(date);
    await dialog.getByLabel("Jam mulai").fill(from);
    await dialog.getByLabel("Jam selesai").fill(to);
    await dialog.getByLabel("Ruangan").fill("Ruang Sidang Uji");
    await dialog.getByLabel("Penguji pertama").selectOption({ label: "Dr. Sari Wulandari" });
    await dialog.getByRole("button", { name: "Jadwalkan sidang" }).click();
    await expect(dialog.getByText("Pilih dua penguji yang berbeda.")).toBeVisible();
    const others = await dialog.getByLabel("Penguji kedua").locator("option").allTextContents();
    const other = others.slice(1).find((label) => label !== "Dr. Sari Wulandari")!;
    await dialog.getByLabel("Penguji kedua").selectOption({ label: other });
    await dialog.getByRole("button", { name: "Jadwalkan sidang" }).click();
    await expect(dialog.getByText("punya jadwal lain pada waktu ini")).toBeVisible();
    // Nobody teaches on a Sunday.
    await dialog.getByLabel("Tanggal").fill(addDays(mondayOf(jakartaDate(new Date())), 13));
    await send(office, "Jadwalkan sidang");
    await expect(office.getByText("Ruang Sidang Uji")).toBeVisible();
    await teacher.goto("/lecturer/notifications");
    await expect(teacher.getByText(/^Sidang skripsi .+/).first()).toBeVisible();
  });

  await test.step("the supervisor confirms the revisions, and the coordinator publishes a grade", async () => {
    await openThesis(teacher, "lecturer", "Chatbot Layanan Akademik Berbahasa Indonesia");
    await press(teacher, "Konfirmasi revisi");
    await send(teacher, "Konfirmasi revisi");
    await expect(teacher.getByText(/perlu mengunggah naskah akhir/)).toBeVisible();
    await expect(teacher.getByRole("button", { name: "Terbitkan nilai" })).toHaveCount(0);

    await openThesis(teacher, "lecturer", "Pengenalan Tulisan Tangan Aksara Jawa dengan Transfer Learning");
    await press(teacher, "Terbitkan nilai");
    await send(teacher, "Terbitkan nilai");
    // 40% of 86, and 30% of 83 and 85.
    await expect(teacher.getByText("Nilai sidang 84,80 (A-)")).toBeVisible();
    await expect(teacher.getByText("Nilai skripsi sudah terbit dan masuk ke transkrip.")).toBeVisible();
  });

  await test.step("an unfinished semester shows as in progress", async () => {
    await office.goto("/admin/graduation");
    // One from the generator. The student whose grade was just published still has a book at home.
    await expect(office.getByRole("link", { name: /^Periksa pendaftaran/ })).toHaveCount(1);
    // Everything except the thesis.
    const row = office.getByRole("row").filter({ hasText: "138 dari 144" }).first();
    await row.getByRole("link").first().click();
    await expect(office).toHaveURL(/\/admin\/users\//);
    // Last semester's KHS has only the thesis, without a grade.
    await office.getByRole("link", { name: "KHS" }).click();
    await expect(office.getByRole("cell", { name: "Dalam Proses" })).toBeVisible();
  });

  await Promise.all([lecturer, writer, student, admin].map(({ context }) => context.close()));
});

test("a student registers for the yudisium, graduates, and checks in to the wisuda", async ({ browser }) => {
  // Five people from the last requirement to the ceremony. A fresh server also builds each page on its first visit.
  test.setTimeout(150_000);
  const NAME = "Galih Ramadhan";
  const open = async (role: "graduate" | "finalStudent" | "lecturer" | "admin" | "parent") => {
    const context = await browser.newContext({ storageState: authFile(role), permissions: ["camera"] });
    return { context, page: await context.newPage() };
  };
  const [graduate, other, lecturer, admin, parent, visitor] = await Promise.all([
    open("graduate"),
    open("finalStudent"),
    open("lecturer"),
    open("admin"),
    open("parent"),
    browser.newContext({ storageState: { cookies: [], origins: [] } }),
  ]);
  const page = graduate.page;
  const office = admin.page;
  await fakeCamera(page);
  /** Presses a button on the page, and the same one in its dialog. */
  const confirm = async (on: Page, name: string, inDialog = name) => {
    await on.locator("main").getByRole("button", { name }).first().click();
    const dialog = on.locator("[role=dialog], [role=alertdialog]");
    await dialog.getByRole("button", { name: inDialog }).click();
    await expect(dialog).toHaveCount(0, { timeout: 15_000 });
  };

  await test.step("a proof counts after the dosen wali accepts it", async () => {
    const student = other.page;
    await student.goto("/student/graduation?view=points");
    const total = student.getByText(/^\d+ dari 100 poin$/);
    const before = Number.parseInt((await total.textContent())!, 10);
    await student.getByRole("button", { name: "Kirim bukti kegiatan" }).click();
    const dialog = student.getByRole("dialog");
    await dialog.getByLabel("Nama kegiatan").fill("Pelatihan Uji");
    await dialog.getByLabel("Jenis kegiatan").selectOption("training");
    await dialog.getByLabel("Tanggal kegiatan").fill(addDays(jakartaDate(new Date()), -2));
    await dialog.getByRole("button", { name: "Kirim bukti" }).click();
    await expect(dialog.getByText("Pilih berkas bukti kegiatan.")).toBeVisible();
    await dialog.getByLabel("Bukti", { exact: true }).setInputFiles(file("bukti.pdf"));
    await dialog.getByRole("button", { name: "Kirim bukti" }).click();
    await expect(dialog).toHaveCount(0, { timeout: 15_000 });
    const link = student.getByRole("link", { name: "Buka bukti “Pelatihan Uji”" });
    const proof = (await link.getAttribute("href"))!;
    for (const [{ context }, status] of [
      [other, 200],
      [lecturer, 200],
      [admin, 200],
      [graduate, 404],
      [parent, 404],
    ] as const)
      expect((await context.request.get(proof)).status()).toBe(status);

    const teacher = lecturer.page;
    await teacher.goto("/lecturer/guidance");
    await teacher.getByRole("button", { name: "Terima “Pelatihan Uji”" }).click();
    const decision = teacher.locator("[role=dialog], [role=alertdialog]");
    await decision.getByRole("button", { name: "Terima" }).click();
    await expect(decision).toHaveCount(0);
    await expect(teacher.getByRole("button", { name: "Terima “Pelatihan Uji”" })).toHaveCount(0);
    await student.reload();
    await expect(total).toHaveText(`${before + 10} dari 100 poin`);
    await student.goto("/student/graduation?view=yudisium");
    await expect(student.getByText(/syarat belum terpenuhi:/)).toBeVisible();
    await expect(student.getByRole("button", { name: "Daftar yudisium" })).toHaveCount(0);
  });

  await test.step("a student who is ready registers, and hears why it came back", async () => {
    await page.goto("/student");
    await expect(page.getByText(/Semua syarat lulus sudah terpenuhi/)).toBeVisible();
    await page.goto("/student/graduation?view=yudisium");
    await confirm(page, "Daftar yudisium");
    await expect(page.getByRole("button", { name: "Batalkan pendaftaran" })).toBeVisible();

    await office.goto("/admin/graduation");
    await office.getByRole("link", { name: `Periksa pendaftaran ${NAME}` }).click();
    await office.getByRole("button", { name: "Kembalikan" }).click();
    const dialog = office.getByRole("dialog");
    await dialog.getByRole("button", { name: "Kembalikan" }).click();
    await expect(dialog.getByText("Tulis alasannya, paling banyak 1.000 huruf.")).toBeVisible();
    await dialog.getByLabel("Alasan").fill("Foto toga belum ada");
    await dialog.getByRole("button", { name: "Kembalikan" }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Foto toga belum ada")).toBeVisible();
    await confirm(page, "Daftar yudisium");
  });

  await test.step("an open matter at the library stops the graduation until it is cleared", async () => {
    await office.reload();
    await office.getByRole("button", { name: "Catat tanggungan: Perpustakaan" }).click();
    const dialog = office.getByRole("dialog");
    await dialog.getByLabel("Yang belum selesai").fill("Satu buku uji");
    await dialog.getByRole("button", { name: "Catat tanggungan" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(office.getByRole("button", { name: "Luluskan" })).toHaveCount(0);
    await page.goto("/student/graduation");
    await expect(page.getByText("Satu buku uji")).toBeVisible();
    await confirm(office, "Nyatakan bebas tanggungan: Perpustakaan", "Nyatakan bebas");
    await confirm(office, "Luluskan");
    await expect(office.getByText(/^Lulus pada .+ Predikat: /)).toBeVisible();
  });

  await test.step("the papers are for the graduate and admins, and anyone can check their code", async () => {
    await page.goto("/student/graduation?view=yudisium");
    const letter = (await page.getByRole("link", { name: "Surat keterangan lulus" }).getAttribute("href"))!;
    const skpi = (await page.getByRole("link", { name: "SKPI" }).getAttribute("href"))!;
    let code = "";
    for (const href of [letter, skpi]) {
      for (const { context } of [graduate, admin]) {
        const pdf = await context.request.get(href);
        expect(pdf.status()).toBe(200);
        expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
        code = pdf.headers()["content-disposition"]!.match(/-([a-z0-9]{12})\.pdf/)![1]!;
      }
      expect((await other.context.request.get(href)).status()).toBe(404);
      for (const { context } of [lecturer, parent]) expect((await context.request.get(href)).status()).toBe(403);
      expect((await visitor.request.get(href)).status()).toBe(401);
    }
    const open = await visitor.newPage();
    await open.goto(`/verify/${code}`);
    await expect(open.getByRole("heading", { name: "Kelulusan ini terdaftar" })).toBeVisible();
    await expect(open.getByText(NAME)).toBeVisible();
    expect(await layoutProblems(open)).toEqual([]);
  });

  await test.step("the tracer study is answered once, and admins see totals", async () => {
    await page.getByRole("button", { name: "Isi tracer study" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Kegiatan utama sekarang").selectOption("studying");
    await expect(dialog.getByLabel("Waktu sampai mulai bekerja")).toHaveCount(0);
    await dialog.getByRole("radio", { name: "4" }).last().check();
    await dialog.getByRole("button", { name: "Kirim jawaban" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Terima kasih, jawaban Anda sudah tersimpan.")).toBeVisible();
    await office.goto("/admin/graduation?view=tracer");
    await expect(office.getByText("6 dari 7 lulusan sudah menjawab.")).toBeVisible();
  });

  await test.step("a seat at the wisuda, and a check-in with the code on the screen", async () => {
    await page.goto("/student/graduation?view=ceremony");
    await page.getByRole("button", { name: "Daftar wisuda" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Ukuran toga").selectOption("L");
    await dialog.getByLabel("Tamu").selectOption("1");
    await dialog.getByRole("button", { name: "Daftar wisuda" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Toga L, 1 tamu")).toBeVisible();

    // An admin moves the wisuda to today, so the check-in is open.
    const now = Date.now();
    const clock = (moment: number) =>
      new Date(moment).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
    const today = jakartaDate(new Date(now));
    const midnight = atJakarta(addDays(today, 1), "00:00").getTime();
    const start = Math.min(now + 30 * 60_000, midnight - 10 * 60_000);
    await office.goto("/admin/graduation?view=ceremony");
    await office.locator("main a[href^='/admin/graduation/ceremonies/']").first().click();
    await office.getByRole("button", { name: "Ubah wisuda" }).click();
    const form = office.getByRole("dialog");
    await form.getByLabel("Tanggal", { exact: true }).fill(today);
    await form.getByLabel("Mulai").fill(clock(start));
    await form.getByLabel("Selesai").fill(clock(Math.min(start + 60 * 60_000, midnight - 60_000)));
    await form.getByLabel("Hari terakhir mendaftar").fill(today);
    await form.getByRole("button", { name: "Simpan wisuda" }).click();
    await expect(form).toHaveCount(0);
    const path = new URL(office.url()).pathname.replace("/admin/graduation", "/api");
    expect((await admin.context.request.get(path)).status()).toBe(200);
    for (const { context } of [graduate, lecturer]) expect((await context.request.get(path)).status()).toBe(403);

    await office.getByRole("button", { name: "Tampilkan QR check-in" }).click();
    const qr = office.getByRole("img", { name: /^Kode QR presensi/ });
    await expect(qr).toBeVisible();
    await scan(page, (await qr.getAttribute("data-code"))!);
    const answer = page.locator("main").getByRole("alert");
    await expect(answer.getByRole("heading", { name: "Hadir", exact: true })).toBeVisible();
    await expect(answer).toContainText("kursi nomor 4");
    await expect(office.getByRole("dialog").getByText("1 dari 4 sudah hadir")).toBeVisible();

    await other.page.goto(`/student/scan?ceremony=${path.split("/").at(-1)}`);
    await other.page.getByRole("button", { name: "Simulasikan Scan" }).click();
    await expect(other.page.getByText("Anda belum terdaftar di wisuda ini.")).toBeVisible();
  });
  await Promise.all([graduate, other, lecturer, admin, parent].map(({ context }) => context.close()));
  await visitor.close();
});

test("a new student does the first steps, checks in to the PKKMB, and gets the certificate", async ({ browser }) => {
  test.setTimeout(150_000);
  const NAME = "Keisha Amalia";
  const open = async (role: "freshman" | "student" | "lecturer" | "admin" | "parent") => {
    const context = await browser.newContext({ storageState: authFile(role), permissions: ["camera"] });
    return { context, page: await context.newPage() };
  };
  const [freshman, older, lecturer, admin, parent, visitor] = await Promise.all([
    open("freshman"),
    open("student"),
    open("lecturer"),
    open("admin"),
    open("parent"),
    browser.newContext({ storageState: { cookies: [], origins: [] } }),
  ]);
  const page = freshman.page;
  const office = admin.page;
  await fakeCamera(page);

  await test.step("only a first-year student has the page", async () => {
    await older.page.goto("/student/first-year");
    await expect(older.page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    for (const [other, home] of [
      [lecturer, "/lecturer"],
      [parent, "/parent"],
    ] as const) {
      await other.page.goto("/student/first-year");
      await expect(other.page).toHaveURL(new RegExp(`${home}$`));
    }
    await older.page.goto("/student/more");
    await expect(older.page.locator("main").getByRole("link", { name: "Mahasiswa Baru" })).toHaveCount(0);
    await page.goto("/student/more");
    await expect(page.locator("main").getByRole("link", { name: "Mahasiswa Baru" })).toBeVisible();
  });

  await test.step("the checklist follows what the student really did", async () => {
    await page.goto("/student/first-year");
    await expect(page.getByText("2 dari 5 langkah selesai")).toBeVisible();
    await page.getByRole("link", { name: "Buka Profil" }).click();
    await page.getByRole("button", { name: "Tampilkan kode QR" }).click();
    await expect(page.getByRole("img", { name: "Kode QR kartu mahasiswa" })).toBeVisible();
    await page.goto("/student/first-year");
    await expect(page.getByText("3 dari 5 langkah selesai")).toBeVisible();
    await page.getByRole("link", { name: "Pesan waktu konsultasi" }).click();
    await page
      .getByRole("button", { name: /^Pesan / })
      .first()
      .click();
    const booking = page.getByRole("dialog");
    await booking.getByLabel("Topik").fill("Perkenalan mahasiswa baru");
    await booking.getByRole("button", { name: "Pesan waktu ini" }).click();
    await expect(page.getByRole("heading", { name: "Jadwal Anda" })).toBeVisible();
    await page.goto("/student/first-year");
    await expect(page.getByText("4 dari 5 langkah selesai")).toBeVisible();
  });

  let path = "";
  await test.step("the code on the screen of the admin gives the last day, and so the certificate", async () => {
    await page.goto("/student/first-year?view=orientation");
    await expect(page.getByText("Hadir", { exact: true })).toHaveCount(3);
    await expect(page.getByRole("link", { name: "Unduh sertifikat" })).toHaveCount(0);

    // An admin moves the last day to now, so the check-in is open at any hour.
    const now = Date.now();
    const clock = (moment: number) =>
      new Date(moment).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
    const today = jakartaDate(new Date(now));
    const midnight = atJakarta(addDays(today, 1), "00:00").getTime();
    const start = Math.min(now + 30 * 60_000, midnight - 10 * 60_000);
    await office.goto("/admin/first-year?view=orientation");
    await office.getByRole("link", { name: "Inaugurasi" }).click();
    await office.getByRole("button", { name: "Ubah hari" }).click();
    const form = office.getByRole("dialog");
    await form.getByLabel("Tempat").fill("");
    await form.getByRole("button", { name: "Simpan hari" }).click();
    await expect(form.getByText("Tulis tempatnya, paling banyak 200 huruf.")).toBeVisible();
    await form.getByLabel("Tempat").fill("Lapangan Uji");
    await form.getByLabel("Tanggal").fill(today);
    await form.getByLabel("Mulai").fill(clock(start));
    await form.getByLabel("Selesai").fill(clock(Math.min(start + 60 * 60_000, midnight - 60_000)));
    await form.getByRole("button", { name: "Simpan hari" }).click();
    await expect(form).toHaveCount(0);
    await expect(office.locator("main").getByText("Lapangan Uji").first()).toBeVisible();

    path = new URL(office.url()).pathname.replace("/admin/first-year/days", "/api/orientation");
    expect((await admin.context.request.get(path)).status()).toBe(200);
    for (const { context } of [freshman, older, lecturer, parent])
      expect((await context.request.get(path)).status()).toBe(403);
    expect((await visitor.request.get(path)).status()).toBe(401);

    await page.goto("/student");
    await expect(page.getByText(/^Inaugurasi berlangsung sekarang/)).toBeVisible();
    await office.getByRole("button", { name: "Tampilkan QR check-in" }).click();
    const qr = office.getByRole("img", { name: /^Kode QR presensi/ });
    await expect(qr).toBeVisible();
    await older.page.goto(`/student/scan?day=${path.split("/").at(-1)}`);
    await scan(page, (await qr.getAttribute("data-code"))!);
    const answer = page.locator("main").getByRole("alert");
    await expect(answer.getByRole("heading", { name: "Hadir", exact: true })).toBeVisible();
    await expect(answer).toContainText("Inaugurasi");
    await expect(answer).toContainText("Sertifikat Anda siap");
    await expect(office.getByRole("dialog").getByText(NAME)).toBeVisible();
    await page.goto("/student/first-year");
    await expect(page.getByRole("heading", { name: "Semua langkah pertama selesai" })).toBeVisible();
  });

  await test.step("the certificate is for its owner and admins, and anyone can check the code", async () => {
    await page.goto("/student/first-year?view=orientation");
    const href = (await page.getByRole("link", { name: "Unduh sertifikat" }).getAttribute("href"))!;
    let code = "";
    for (const { context } of [freshman, admin]) {
      const pdf = await context.request.get(href);
      expect(pdf.status()).toBe(200);
      expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
      code = pdf.headers()["content-disposition"]!.match(/-([a-z0-9]{12})\.pdf/)![1]!;
    }
    for (const { context } of [older, parent]) expect((await context.request.get(href)).status()).toBe(404);
    expect((await visitor.request.get(href)).status()).toBe(401);
    const check = await visitor.newPage();
    await check.goto(`/verify/${code}`);
    await expect(check.getByRole("heading", { name: "Sertifikat ini terdaftar" })).toBeVisible();
    await expect(check.getByText(NAME)).toBeVisible();
    expect(await layoutProblems(check)).toEqual([]);
    await page.goto("/student/graduation?view=points");
    await expect(page.getByText("15 dari 100 poin")).toBeVisible();
    await expect(page.getByText("Hadir di setiap hari PKKMB: 15 poin.")).toBeVisible();
  });

  await test.step("a corrected day takes the certificate back", async () => {
    await office.keyboard.press("Escape");
    await expect(office.getByRole("dialog")).toHaveCount(0);
    await office.reload();
    await office.getByRole("button", { name: `Batalkan kehadiran ${NAME}` }).click();
    await expect(office.getByRole("button", { name: `Tandai ${NAME} hadir` })).toBeVisible();
    await page.goto("/student/first-year?view=orientation");
    await expect(page.getByRole("link", { name: "Unduh sertifikat" })).toHaveCount(0);
  });

  await test.step("an admin arranges the groups and the campus information", async () => {
    await office.goto("/admin/first-year?view=groups");
    await expect(office.getByRole("heading", { name: "2 mahasiswa belum punya gugus" })).toBeVisible();
    await office.getByRole("button", { name: "Tambah gugus" }).click();
    const dialog = office.getByRole("dialog");
    await dialog.getByRole("button", { name: "Tambah gugus" }).click();
    await expect(dialog.getByText("Pilih kakak pendamping.")).toBeVisible();
    await dialog.getByLabel("Kakak pendamping").selectOption({ index: 1 });
    await dialog.getByRole("button", { name: "Tambah gugus" }).click();
    await expect(dialog).toHaveCount(0);
    await office.getByRole("button", { name: "Bagi semua yang tersisa" }).click();
    await expect(office.getByRole("heading", { name: "2 mahasiswa belum punya gugus" })).toHaveCount(0);
    await office.goto("/admin/first-year?only=open");
    await expect(office.getByRole("row").filter({ hasText: NAME })).toContainText("PKKMB");

    await office.goto("/admin/first-year?view=campus");
    await office.getByRole("button", { name: "Tambah pertanyaan" }).click();
    await dialog.getByLabel("Pertanyaan").fill("Di mana saya parkir?");
    await dialog.getByLabel("Jawaban").fill("Di belakang Gedung C.");
    await dialog.getByRole("button", { name: "Tambah pertanyaan" }).click();
    await expect(dialog).toHaveCount(0);
    await page.goto("/student/first-year?view=campus");
    await page.getByText("Di mana saya parkir?").click();
    await expect(page.getByText("Di belakang Gedung C.")).toBeVisible();
  });

  await Promise.all([freshman, older, lecturer, admin, parent].map(({ context }) => context.close()));
  await visitor.close();
});

test("an internship goes from the place to the grade", async ({ browser }) => {
  test.slow();
  const open = async (role: "lecturer" | "finalStudent" | "student" | "parent" | "admin") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [lecturer, writer, student, parent, admin] = await Promise.all([
    open("lecturer"),
    open("finalStudent"),
    open("student"),
    open("parent"),
    open("admin"),
  ]);
  const teacher = lecturer.page;
  const page = writer.page;
  const dialogOf = (from: Page) => from.getByRole("dialog");
  const press = (from: Page, name: string | RegExp) =>
    from.locator("main").getByRole("button", { name }).first().click();
  const send = async (from: Page, name: string) => {
    await dialogOf(from).getByRole("button", { name }).click();
    await expect(dialogOf(from)).toBeHidden();
  };
  const openByStatus = async (status: string) => {
    await teacher.goto("/lecturer/internship");
    const row = teacher.getByRole("row").filter({ has: teacher.getByText(status, { exact: true }) });
    await row.first().getByRole("link").click();
    await expect(teacher.getByRole("heading", { name: "Langkah berikutnya" })).toBeVisible();
  };

  await test.step("a student with too few SKS sees what is needed for both courses", async () => {
    await student.page.goto("/student/internship");
    await expect(student.page.getByRole("heading", { name: "Syarat Kerja Praktik" })).toBeVisible();
    await expect(student.page.getByText(/^\d+ dari 80 SKS lulus$/)).toBeVisible();
    await student.page.getByRole("link", { name: "Kuliah Kerja Nyata" }).click();
    await expect(student.page.getByText(/^\d+ dari 100 SKS lulus$/)).toBeVisible();
    await expect(student.page.getByRole("button", { name: "Ajukan tempat" })).toHaveCount(0);
  });

  await test.step("the coordinator returns nothing without a note, and assigns a supervisor", async () => {
    await teacher.goto("/lecturer");
    await expect(teacher.getByText(/magang atau KKN menunggu tindakan Anda/)).toBeVisible();
    await openByStatus("Tempat diajukan");
    await press(teacher, "Kembalikan pengajuan");
    await dialogOf(teacher).getByRole("button", { name: "Kembalikan pengajuan" }).click();
    await expect(dialogOf(teacher).getByText("Tulis catatan agar mahasiswa tahu")).toBeVisible();
    await teacher.keyboard.press("Escape");
    await expect(dialogOf(teacher)).toBeHidden();

    await press(teacher, "Setujui tempat");
    await dialogOf(teacher).getByRole("button", { name: "Setujui tempat" }).click();
    await expect(dialogOf(teacher).getByText("Pilih dosen pembimbing.")).toBeVisible();
    await dialogOf(teacher).getByLabel("Dosen pembimbing").selectOption({ index: 1 });
    await send(teacher, "Setujui tempat");
    await expect(teacher.getByText("Sedang berjalan", { exact: true })).toBeVisible();
    await expect(teacher.getByRole("button", { name: "Setujui tempat" })).toHaveCount(0);
  });

  /** Weekends are never in the generated logbook. */
  const freeDays = Array.from({ length: 8 }, (_, index) => addDays(jakartaDate(new Date()), -1 - index)).filter(
    isWeekend,
  );
  const activity = (index: number) => `Kegiatan uji ${index}`;
  let detail = "";

  await test.step("the student writes in the logbook, and the supervisor sends a day back", async () => {
    await page.goto("/student/internship");
    await expect(page.getByRole("heading", { name: "Logbook" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Unggah laporan" })).toHaveCount(0);
    for (const [index, day] of freeDays.slice(0, 2).entries()) {
      await press(page, "Isi logbook");
      await dialogOf(page).getByLabel("Tanggal").fill(day);
      if (index === 0) {
        await dialogOf(page).getByRole("button", { name: "Simpan catatan" }).click();
        await expect(dialogOf(page).getByText("Tulis apa yang dikerjakan")).toBeVisible();
      }
      await dialogOf(page).getByLabel("Kegiatan").fill(activity(index));
      await send(page, "Simpan catatan");
      await expect(page.getByText(activity(index))).toBeVisible();
    }

    await teacher.goto("/lecturer/internship");
    const name = await page.request.get("/student/profile").then((answer) => answer.text());
    const links = teacher.getByRole("row").filter({ hasText: "Konfirmasi logbook" }).getByRole("link");
    const own = (await links.allTextContents()).findIndex((text) => name.includes(text));
    detail = (await links.nth(own).getAttribute("href"))!;
    await teacher.goto(detail);
    const entry = teacher.getByRole("listitem").filter({ hasText: activity(0) });
    await entry.getByRole("button", { name: /^Minta perbaikan/ }).click();
    await dialogOf(teacher).getByLabel("Catatan untuk mahasiswa").fill("Tulis juga hasilnya");
    await send(teacher, "Minta perbaikan");
    await expect(entry.getByText("Tanggapan pembimbing: Tulis juga hasilnya")).toBeVisible();

    await page.reload();
    const returned = page.getByRole("listitem").filter({ hasText: activity(0) });
    await returned.getByRole("button", { name: /^Ubah catatan/ }).click();
    await dialogOf(page)
      .getByLabel("Kegiatan")
      .fill(`${activity(0)}, hasilnya selesai`);
    await send(page, "Simpan catatan");
    await expect(returned.getByText("Menunggu konfirmasi")).toBeVisible();
  });

  await test.step("the report can be uploaded once 8 days are confirmed, and comes back once", async () => {
    await teacher.reload();
    await press(teacher, "Konfirmasi semua (4)");
    await send(teacher, "Konfirmasi semua (4)");
    await expect(teacher.getByText("8 dari 8 catatan dikonfirmasi").filter({ visible: true })).toBeVisible();
    await expect(teacher.getByRole("button", { name: "Beri nilai" })).toHaveCount(0);

    await page.reload();
    await press(page, "Unggah laporan");
    await dialogOf(page).getByLabel("Laporan").setInputFiles(file("laporan.docx"));
    await dialogOf(page).getByRole("button", { name: "Unggah laporan" }).click();
    await expect(dialogOf(page).getByText("Laporan harus berupa PDF.")).toBeVisible();
    await dialogOf(page).getByLabel("Laporan").setInputFiles(file("laporan.pdf"));
    await send(page, "Unggah laporan");
    const report = (await page.getByRole("link", { name: "Buka laporan" }).getAttribute("href"))!;
    for (const [context, status] of [
      [writer.context, 200],
      [lecturer.context, 200],
      [admin.context, 200],
      [student.context, 404],
      [parent.context, 404],
    ] as const) {
      expect((await context.request.get(report)).status()).toBe(status);
    }

    await teacher.reload();
    await press(teacher, "Minta perbaikan laporan");
    await dialogOf(teacher).getByLabel("Catatan untuk mahasiswa").fill("Tambahkan lampiran");
    await send(teacher, "Minta perbaikan laporan");
    await page.reload();
    await expect(page.getByText("Laporan perlu diperbaiki. Catatan: Tambahkan lampiran")).toBeVisible();
    await press(page, "Ganti laporan");
    await dialogOf(page).getByLabel("Laporan").setInputFiles(file("laporan-baru.pdf"));
    await send(page, "Ganti laporan");
    await expect(page.getByText("Laporan sudah ada.")).toBeVisible();
  });

  await test.step("the supervisor gives the grade, and everyone reads what they may", async () => {
    await teacher.reload();
    await press(teacher, "Beri nilai");
    const dialog = dialogOf(teacher);
    await dialog.getByLabel("Nilai pembimbing lapangan").fill("101");
    await dialog.getByLabel("Nilai Anda sebagai pembimbing").fill("85");
    await dialog.getByRole("button", { name: "Beri nilai" }).click();
    await expect(dialog.getByText("Tulis kedua nilai dari 0 sampai 100")).toBeVisible();
    await dialog.getByLabel("Nilai pembimbing lapangan").fill("82,5");
    // 40% of 82.5, and 60% of 85.
    await expect(dialog.getByRole("status")).toContainText("A- (84)");
    await send(teacher, "Beri nilai");
    await expect(teacher.getByText("Nilai sudah terbit dan masuk ke transkrip.")).toBeVisible();

    await page.goto("/student/grades?view=transcript");
    await expect(page.getByRole("row").filter({ hasText: "Kuliah Kerja Nyata" })).toContainText("A-");
    await admin.page.goto(detail.replace("/lecturer/", "/admin/"));
    await expect(admin.page.getByText("Nilai sudah terbit dan masuk ke transkrip.")).toBeVisible();
    await expect(admin.page.locator("main").getByRole("button")).toHaveCount(0);
    await admin.page.goto("/admin/history?view=grades");
    await expect(admin.page.getByText("Nilai magang atau KKN diterbitkan").first()).toBeVisible();
    expect((await student.page.goto(detail))!.url()).not.toContain("/lecturer/");
  });

  await Promise.all([lecturer, writer, student, parent, admin].map(({ context }) => context.close()));
});

test("an MBKM is approved twice, graded by the supervisor, and logged", async ({ browser }) => {
  test.slow();
  const open = async (role: "lecturer" | "admin") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [lecturer, admin] = await Promise.all([open("lecturer"), open("admin")]);
  const dialogOf = (page: Page) => page.getByRole("dialog");
  let student = "";

  await test.step("the dosen wali decides first, and a no needs a note", async () => {
    await lecturer.page.goto("/lecturer");
    await lecturer.page.getByRole("link", { name: "Buka MBKM" }).click();
    const approve = lecturer.page.getByRole("button", { name: /^Setujui MBKM / });
    student = (await approve.getAttribute("aria-label"))!.replace("Setujui MBKM ", "");
    await lecturer.page.getByRole("button", { name: `Tolak MBKM ${student}` }).click();
    await dialogOf(lecturer.page).getByRole("button", { name: "Tolak", exact: true }).click();
    await expect(dialogOf(lecturer.page).getByText(/^Tulis alasannya/)).toBeVisible();
    await lecturer.page.keyboard.press("Escape");
    await approve.click();
    await dialogOf(lecturer.page).getByRole("button", { name: "Setujui", exact: true }).click();
    await expect(dialogOf(lecturer.page)).toBeHidden();
    await expect(approve).toHaveCount(0);
  });

  await test.step("the admin chooses who looks after the student", async () => {
    await admin.page.goto("/admin/internship?course=mbkm");
    await admin.page.getByRole("button", { name: `Setujui MBKM ${student}` }).click();
    await dialogOf(admin.page).getByRole("button", { name: "Setujui", exact: true }).click();
    await expect(dialogOf(admin.page).getByText("Pilih dosen pembimbing.")).toBeVisible();
    await dialogOf(admin.page).getByLabel("Dosen pembimbing").selectOption({ index: 1 });
    await dialogOf(admin.page).getByRole("button", { name: "Setujui", exact: true }).click();
    await expect(dialogOf(admin.page)).toBeHidden();
    await expect(admin.page.getByRole("button", { name: `Setujui MBKM ${student}` })).toHaveCount(0);
  });

  await test.step("the supervisor grades every course at once", async () => {
    await lecturer.page.reload();
    const grade = lecturer.page.getByRole("button", { name: /^Beri nilai MBKM / }).first();
    const name = (await grade.getAttribute("aria-label"))!;
    await grade.click();
    const send = dialogOf(lecturer.page).getByRole("button", { name: "Beri nilai", exact: true });
    await send.click();
    await expect(dialogOf(lecturer.page).getByText(/^Tulis nilai setiap mata kuliah/)).toBeVisible();
    for (const field of await dialogOf(lecturer.page).getByRole("textbox").all()) await field.fill("87,5");
    await expect(dialogOf(lecturer.page).getByText("Nilai A").first()).toBeVisible();
    await send.click();
    await expect(dialogOf(lecturer.page)).toBeHidden();
    await expect(lecturer.page.getByRole("button", { name })).toHaveCount(0);
    await admin.page.goto("/admin/history");
    await expect(admin.page.getByText("Nilai MBKM diterbitkan").first()).toBeVisible();
  });

  await Promise.all([lecturer, admin].map(({ context }) => context.close()));
});

test("a student asks for a scholarship and relief, and a bill is paid in parts", async ({ browser }) => {
  test.slow();
  const open = async (role: "parent" | "student" | "admin") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [student, admin, parent] = await Promise.all([open("student"), open("admin"), open("parent")]);
  const dialogOf = (page: Page) => page.getByRole("dialog");
  const ACTIVE = "Beasiswa Aktivis Kampus";

  await test.step("the student sees why some are closed for them, and applies for one", async () => {
    await student.page.goto("/student/payments");
    await student.page.getByRole("link", { name: "Beasiswa", exact: true }).click();
    await expect(student.page.getByText("Kuota beasiswa ini sudah penuh.")).toBeVisible();
    await expect(student.page.getByText("IPK di bawah minimum beasiswa ini.")).toBeVisible();
    await student.page.getByRole("button", { name: `Ajukan beasiswa: ${ACTIVE}` }).click();
    await dialogOf(student.page).getByRole("button", { name: "Kirim pengajuan" }).click();
    await expect(dialogOf(student.page).getByText(/^Tulis alasannya/)).toBeVisible();
    await dialogOf(student.page).getByLabel("Alasan").fill("Saya aktif di himpunan.");
    await dialogOf(student.page).getByRole("button", { name: "Kirim pengajuan" }).click();
    await expect(dialogOf(student.page)).toBeHidden();
    await expect(student.page.getByText("Admin akan memeriksa pengajuan Anda.")).toBeVisible();
    await expect(student.page.getByRole("button", { name: /^Ajukan beasiswa/ })).toHaveCount(0);
  });

  await test.step("the last place goes to one student only", async () => {
    await admin.page.goto("/admin/payments/scholarships");
    await admin.page
      .getByRole("button", { name: /^Setujui beasiswa untuk (?!Raka Pratama)/ })
      .first()
      .click();
    await dialogOf(admin.page).getByRole("button", { name: "Setujui beasiswa" }).click();
    await expect(dialogOf(admin.page)).toBeHidden();
    await admin.page.getByRole("button", { name: "Setujui beasiswa untuk Raka Pratama" }).click();
    await dialogOf(admin.page).getByRole("button", { name: "Setujui beasiswa" }).click();
    await expect(dialogOf(admin.page).getByText("Kuota beasiswa ini sudah penuh.")).toBeVisible();
    await admin.page.keyboard.press("Escape");
    await admin.page.getByRole("button", { name: "Tolak pengajuan Raka Pratama" }).click();
    await dialogOf(admin.page).getByLabel("Alasan").fill("Kuotanya sudah habis.");
    await dialogOf(admin.page).getByRole("button", { name: "Tolak pengajuan" }).click();
    await expect(dialogOf(admin.page)).toBeHidden();
    await student.page.reload();
    await expect(student.page.getByText("Catatan admin: Kuotanya sudah habis.")).toBeVisible();
  });

  let bill = "";
  await test.step("relief lowers the bill, and the parent never reads the reason", async () => {
    await student.page.goto("/student/payments");
    await student.page.getByRole("link", { name: /^Bayar tagihan: Biaya SKS/ }).click();
    await student.page.getByRole("button", { name: "Minta keringanan" }).click();
    await dialogOf(student.page).getByLabel("Alasan").fill("Rahasia keluarga kami.");
    await dialogOf(student.page).getByRole("button", { name: "Kirim permintaan" }).click();
    await expect(dialogOf(student.page)).toBeHidden();
    bill = new URL(student.page.url()).pathname;

    await admin.page.goto("/admin/payments/relief");
    await admin.page.getByRole("button", { name: "Setujui keringanan untuk Raka Pratama" }).click();
    await dialogOf(admin.page).getByRole("button", { name: "Setujui keringanan" }).click();
    await expect(dialogOf(admin.page).getByText(/^Tulis angka bulat lebih dari 0/)).toBeVisible();
    await dialogOf(admin.page).getByLabel("Potongan (Rp)").fill("500.000");
    await dialogOf(admin.page).getByRole("button", { name: "Setujui keringanan" }).click();
    await expect(dialogOf(admin.page)).toBeHidden();

    await student.page.reload();
    await expect(student.page.getByText(/^Tagihan berkurang Rp\s?500\.000/)).toBeVisible();
    await parent.page.goto(bill.replace("/student/", "/parent/"));
    await expect(parent.page.getByText("Keringanan", { exact: true })).toBeVisible();
    expect(await parent.page.content()).not.toContain("Rahasia keluarga kami.");
  });

  await test.step("the student can choose parts, and change back", async () => {
    const choose = async (button: string, choice: string) => {
      await student.page.getByRole("button", { name: button }).click();
      await dialogOf(student.page)
        .getByRole("radio", { name: new RegExp(`^${choice}`) })
        .check();
      await dialogOf(student.page).getByRole("button", { name: "Simpan cara membayar" }).click();
      await expect(dialogOf(student.page)).toBeHidden();
    };
    await choose("Bayar dengan cicilan", "3 kali cicilan");
    await expect(student.page.getByRole("heading", { name: "Cicilan 3 dari 3" })).toBeVisible();
    await choose("Ubah cara membayar", "Sekaligus");
    await expect(student.page.getByRole("heading", { name: /^Cicilan \d/ })).toHaveCount(0);
  });

  await test.step("the parent pays the last part of the other child, and each part has a receipt", async () => {
    await parent.page.goto("/parent/payments");
    await parent.page.getByRole("combobox", { name: "Pilih anak" }).selectOption({ label: "Dinda Pratama" });
    await expect(parent.page.getByText(/^Cicilan 2 dari 2/)).toBeVisible();
    await parent.page.getByRole("link", { name: /^Bayar tagihan: Biaya SKS/ }).click();
    await parent.page.getByRole("radio", { name: "Bank Demo A" }).check();
    await parent.page.getByRole("button", { name: "Buat nomor virtual account" }).click();
    await parent.page.getByRole("button", { name: "Simulasikan Pembayaran" }).click();
    const receipts = parent.page.getByRole("link", { name: /^Unduh kuitansi cicilan/ });
    await expect(receipts).toHaveCount(2);
    for (const receipt of await receipts.all()) {
      const pdf = (await receipt.getAttribute("href"))!;
      const response = await parent.page.request.get(pdf);
      expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
      expect((await student.page.request.get(pdf)).status()).toBe(404);
    }
    // The next test starts with the first child again.
    await parent.context.clearCookies({ name: "semesta-child" });
  });

  await Promise.all([student, admin, parent].map(({ context }) => context.close()));
});

test("a parent follows only the own children, and pays a bill once", async ({ browser, playwright, baseURL }) => {
  test.slow();
  const open = async (role: "parent" | "student" | "finalStudent" | "lecturer" | "admin") => {
    const context = await browser.newContext({ storageState: authFile(role) });
    return { context, page: await context.newPage() };
  };
  const [parent, child, other, advisor, office] = await Promise.all([
    open("parent"),
    open("student"),
    open("finalStudent"),
    open("lecturer"),
    open("admin"),
  ]);
  const picker = parent.page.getByRole("combobox", { name: "Pilih anak" });
  const chosen = () => picker.locator("option:checked").textContent();

  await test.step("the child chosen once stays chosen, and a notification changes it", async () => {
    await parent.page.goto("/parent");
    expect(await chosen()).toBe("Raka Pratama");
    await expect(parent.page.getByRole("heading", { name: "Peringatan kehadiran" })).toBeVisible();
    await picker.selectOption({ label: "Dinda Pratama" });
    await expect
      .poll(async () => (await parent.context.cookies()).some(({ name }) => name === "semesta-child"))
      .toBe(true);
    await parent.page.goto("/parent/attendance");
    expect(await chosen()).toBe("Dinda Pratama");

    await parent.page.goto("/parent/notifications");
    await parent.page.getByRole("link", { name: /^Raka Pratama sudah alpa/ }).click();
    await expect(parent.page).toHaveURL(/\/parent\/attendance$/);
    expect(await chosen()).toBe("Raka Pratama");
  });

  await test.step("nothing leads into a class or a meeting", async () => {
    for (const path of ["/parent", "/parent/schedule", "/parent/schedule?view=day"]) {
      await parent.page.goto(path);
      await expect(parent.page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(parent.page.getByRole("link", { name: /Gabung|Scan/ })).toHaveCount(0);
      expect(await parent.page.content()).not.toMatch(/meetingUrl":"http/);
    }
  });

  await test.step("the student and the parent press pay together, and get one receipt", async () => {
    await parent.page.goto("/parent/payments");
    await parent.page.getByRole("link", { name: /^Bayar tagihan: Biaya SKS/ }).click();
    await parent.page.getByRole("button", { name: "Buat nomor virtual account" }).click();
    await expect(parent.page.getByText("Pilih salah satu bank dulu.")).toBeVisible();
    await parent.page.getByRole("radio", { name: "Bank Demo A" }).check();
    await parent.page.getByRole("button", { name: "Buat nomor virtual account" }).click();
    await expect(parent.page.getByRole("timer")).toHaveText(/^23:5\d:\d{2}$/);
    const billPath = new URL(parent.page.url()).pathname.replace("/parent/", "/student/");
    await child.page.goto(billPath);

    const pages = [parent.page, child.page];
    await Promise.all(pages.map((page) => page.getByRole("button", { name: "Simulasikan Pembayaran" }).click()));
    const receipts = await Promise.all(
      pages.map(async (page) => {
        await expect(page.getByRole("heading", { name: "Kuitansi Pembayaran" })).toBeVisible();
        return page.getByText(/^KW-\d{8}-/).textContent();
      }),
    );
    expect(receipts[0]).toBe(receipts[1]);

    const pdf = (await parent.page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href"))!;
    for (const { page } of [parent, child, office]) {
      const response = await page.request.get(pdf);
      expect(response.status()).toBe(200);
      expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
    }
    for (const { page } of [other, advisor]) expect((await page.request.get(pdf)).status()).toBe(404);
    const visitor = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    expect((await visitor.get(pdf)).status()).toBe(401);
    await visitor.dispose();
    await other.page.goto(billPath);
    await expect(other.page.getByRole("heading", { name: "Biaya SKS" })).toHaveCount(0);
  });

  await test.step("Status Kuliah opens for the family and the advisor, and not for another student", async () => {
    await parent.page.goto("/parent/status");
    const pdf = (await parent.page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href"))!;
    for (const { page } of [parent, child, advisor, office]) expect((await page.request.get(pdf)).status()).toBe(200);
    expect((await other.page.request.get(pdf)).status()).toBe(404);
    await advisor.page.goto(`/lecturer/guidance/${pdf.split("/")[3]}/status`);
    await expect(advisor.page.getByRole("heading", { level: 1 })).toHaveText("Status kuliah Raka Pratama");

    await other.page.goto("/student/status");
    const theirs = (await other.page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href"))!;
    for (const path of [theirs, theirs.replace(/status$/, "transcript")]) {
      expect((await parent.page.request.get(path)).status()).toBe(404);
    }
  });

  await test.step("an admin links a parent, and the student sees who it is", async () => {
    await office.page.goto("/admin/parents");
    await office.page.getByRole("button", { name: "Hubungkan orang tua" }).click();
    const dialog = office.page.getByRole("dialog");
    const save = dialog.getByRole("button", { name: "Hubungkan orang tua" });
    await save.click();
    await expect(dialog.getByText("Pilih mahasiswa.")).toBeVisible();
    await dialog.getByLabel("Mahasiswa").selectOption({ label: "Raka Pratama (2410001)" });
    await dialog.getByLabel("Hubungan").selectOption("guardian");
    await dialog.getByLabel("Nama orang tua").fill("Wali Percobaan");
    await save.click();
    await expect(dialog).toBeHidden();
    await child.page.goto("/student/profile");
    await expect(child.page.getByText("Wali Percobaan")).toBeVisible();

    await office.page.getByRole("button", { name: "Putuskan Wali Percobaan dari Raka Pratama" }).click();
    await dialog.getByRole("button", { name: "Putuskan" }).click();
    await expect(dialog).toBeHidden();
    await child.page.reload();
    await expect(child.page.getByText("Hendra Pratama")).toBeVisible();
    await expect(child.page.getByText("Wali Percobaan")).toHaveCount(0);
  });

  await test.step("an admin changes a status with a reason, and sends reminders", async () => {
    await office.page.goto("/admin/status?view=on_leave");
    // The test of the letters approves a second cuti, so there can be two.
    await office.page
      .getByRole("button", { name: /^Ubah status/ })
      .first()
      .click();
    const dialog = office.page.getByRole("dialog");
    const save = dialog.getByRole("button", { name: "Simpan status" });
    await dialog.getByLabel("Status").selectOption("withdrawn");
    await save.click();
    await expect(dialog.getByText(/^Tulis alasannya/)).toBeVisible();
    await dialog.getByLabel("Alasan").fill("Pindah kampus");
    await save.click();
    await expect(dialog).toBeHidden();
    await office.page.goto("/admin/status?view=withdrawn");
    await expect(office.page.getByText("Pindah kampus")).toBeVisible();

    await office.page.goto("/admin/payments");
    await office.page.getByRole("button", { name: "Ingatkan yang belum membayar" }).click();
    await expect(office.page.getByText(/^\d+ pengingat terkirim\.$/)).toBeVisible();
    await office.page.getByRole("button", { name: "Ingatkan yang belum membayar" }).click();
    await expect(office.page.getByText("Tidak ada pengingat baru untuk dikirim.")).toBeVisible();
  });
  await Promise.all([parent, child, other, advisor, office].map(({ context }) => context.close()));
});

test("a student becomes an assistant, prepares drafts for the lecturer, and logs hours", async ({ browser }) => {
  test.setTimeout(180_000);
  const open = async (role: "finalStudent" | "student" | "lecturer" | "admin" | "parent") => {
    const context = await browser.newContext({ storageState: authFile(role), locale: "id-ID" });
    return { context, page: await context.newPage() };
  };
  const [helper, student, lecturer, admin, parent] = await Promise.all([
    open("finalStudent"),
    open("student"),
    open("lecturer"),
    open("admin"),
    open("parent"),
  ]);
  const UNIT = "Perpustakaan Pusat";
  const NAME = "Raka Pratama";
  const item = (page: Page, text: string) => page.locator("main li").filter({ hasText: text });

  await test.step("a student applies, and an admin says yes", async () => {
    const { page } = student;
    await page.goto("/student/assistants");
    await expect(page.getByRole("heading", { name: "Asisten", level: 1 })).toBeVisible();
    await item(page, UNIT)
      .getByRole("button", { name: `Lamar sebagai asisten ${UNIT}` })
      .click();
    const form = page.getByRole("dialog");
    await form.getByRole("button", { name: "Kirim lamaran" }).click();
    await expect(form.getByText("Tulis alasan, paling banyak 1.000 huruf.")).toBeVisible();
    await form.getByLabel("Mengapa Anda cocok?").fill("Saya sudah pernah bekerja di sini.");
    await form.getByRole("button", { name: "Kirim lamaran" }).click();
    await expect(form).toHaveCount(0);
    await expect(item(page, UNIT).getByText("Menunggu keputusan")).toBeVisible();

    const office = admin.page;
    await office.goto("/admin/assistants");
    await office.getByRole("button", { name: `Setujui ${NAME} sebagai asisten` }).click();
    await office.getByRole("dialog").getByRole("button", { name: "Setujui" }).click();
    await expect(office.getByRole("dialog")).toHaveCount(0);
    await page.goto("/student/assistants");
    await expect(
      page.getByText("Setiap mahasiswa hanya bisa punya satu posisi asisten dalam satu semester."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Lamar sebagai/ })).toHaveCount(0);
  });

  await test.step("last semester gave a certificate that anyone can check", async () => {
    const { page, context } = student;
    await page.goto("/student/assistants?view=applications");
    const href = (await page.getByRole("link", { name: "Unduh sertifikat (PDF)" }).getAttribute("href"))!;
    const pdf = await context.request.get(href);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
    for (const other of [parent, helper]) expect((await other.context.request.get(href)).status()).toBe(404);
    const code = pdf.headers()["content-disposition"]!.match(/-([a-z0-9]{12})\.pdf/)![1]!;
    const visitor = await browser.newContext({ locale: "id-ID" });
    const check = await visitor.newPage();
    await check.goto(`/verify/${code}`);
    await expect(check.getByText("Sertifikat Asisten Mahasiswa")).toBeVisible();
    await expect(check.getByText(NAME)).toBeVisible();
    await visitor.close();
    await page.goto("/student/graduation?view=points");
    await expect(page.getByText(`Asisten ${UNIT}: 15 poin.`)).toBeVisible();
  });

  let classPath = "";
  await test.step("an Asisten Dosen reaches the class, without grades or analytics", async () => {
    const { page } = helper;
    await page.goto("/student/assistants");
    await page.getByRole("link", { name: "Buka kelas" }).click();
    await expect(page).toHaveURL(/\/student\/assistants\/[0-9a-f-]{36}$/);
    classPath = new URL(page.url()).pathname;
    const tabs = page.getByRole("navigation", { name: "Bagian kelas" });
    await expect(tabs.getByRole("link", { name: "Diskusi" })).toBeVisible();
    for (const hidden of ["Nilai", "Analitik", "Pengumuman"]) {
      await expect(tabs.getByRole("link", { name: hidden, exact: true })).toHaveCount(0);
    }
    // Nobody else has this page, and it opens no other class.
    for (const other of [student, parent, lecturer]) {
      await other.page.goto(classPath);
      await expect(other.page.getByRole("link", { name: "Kembali ke Asisten" })).toHaveCount(0);
    }
    const id = classPath.split("/").at(-1)!;
    await page.goto(`/lecturer/classes/${id}`);
    await expect(page).toHaveURL(/\/student$/);
    expect(await layoutProblems(page)).toEqual([]);
  });

  await test.step("materials and scores stay drafts until the lecturer publishes them", async () => {
    const { page } = helper;
    await page.goto(`${classPath}?tab=materials`);
    await page.getByRole("button", { name: "Tambah materi" }).first().click();
    const form = page.getByRole("dialog");
    await expect(form.getByText("Materi disimpan sebagai draf. Dosen yang menerbitkannya.")).toBeVisible();
    await page.keyboard.press("Escape");

    const lecturerPath = classPath.replace("/student/assistants", "/lecturer/classes");
    await lecturer.page.goto(`${lecturerPath}?tab=materials`);
    await expect(lecturer.page.getByText("Disiapkan asisten").first()).toBeVisible();
    await page.goto(`${classPath}?tab=discussion`);
    await expect(page.locator("main").getByRole("link").first()).toBeVisible();
  });

  await test.step("the lecturer confirms the hours that the assistant wrote down", async () => {
    const { page } = helper;
    await page.goto("/student/assistants?view=hours");
    await page.getByRole("button", { name: "Catat jam kerja" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Jumlah jam").fill("1,2");
    await form.getByLabel("Yang dikerjakan").fill("Uji catatan jam");
    await form.getByRole("button", { name: "Catat jam kerja" }).click();
    await expect(form.getByText("Isi 0,5 sampai 12 jam, dalam kelipatan setengah jam.")).toBeVisible();
    await form.getByLabel("Jumlah jam").fill("1,5");
    await form.getByRole("button", { name: "Catat jam kerja" }).click();
    await expect(form).toHaveCount(0);
    await expect(item(page, "Uji catatan jam").getByText("1,5 jam")).toBeVisible();

    const teacher = lecturer.page;
    await teacher.goto("/lecturer/assistants?view=hours");
    await item(teacher, "Uji catatan jam")
      .getByRole("button", { name: /^Konfirmasi catatan/ })
      .click();
    await teacher.getByRole("dialog").getByRole("button", { name: "Konfirmasi" }).click();
    await expect(teacher.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(item(page, "Uji catatan jam").getByText("Dikonfirmasi")).toBeVisible();
    await expect(item(page, "Uji catatan jam").getByRole("button")).toHaveCount(0);
  });

  await test.step("the lecturer chooses, and the class closes when a position is ended", async () => {
    const teacher = lecturer.page;
    await teacher.goto("/lecturer/assistants");
    await teacher
      .getByRole("button", { name: /^Pilih .* sebagai asisten$/ })
      .first()
      .click();
    await teacher.getByRole("dialog").getByRole("button", { name: "Pilih" }).click();
    await expect(teacher.getByRole("dialog")).toHaveCount(0);
    await expect(teacher.getByRole("button", { name: /^Pilih .* sebagai asisten$/ })).toHaveCount(0);

    await teacher.getByRole("button", { name: /^Hentikan tugas/ }).click();
    await teacher.getByRole("dialog").getByLabel("Alasan").fill("Selesai lebih awal");
    await teacher.getByRole("dialog").getByRole("button", { name: "Hentikan tugas" }).click();
    await expect(teacher.getByRole("dialog")).toHaveCount(0);
    await helper.page.goto(classPath);
    await expect(helper.page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await parent.page.goto("/student/assistants");
    await expect(parent.page).toHaveURL(/\/parent$/);
  });

  await Promise.all([helper, student, lecturer, admin, parent].map(({ context }) => context.close()));
});

// The two periods come last, because they end with new data for the tests of every page.
test.describe("Semester antara", () => {
  test.beforeAll(({ browser }) => generatePeriod(browser, "Semester antara"));
  test.afterAll(({ browser }) => generatePeriod(browser, "Normal"));

  test("fits every screen and language", async ({ browser }) => {
    test.slow();
    const pages = {
      student: ["/student", "/student/krs", "/student/plan"],
      lecturer: ["/lecturer", "/lecturer/internship?course=mbkm"],
      admin: ["/admin", "/admin/payments"],
    } as const;
    await Promise.all(
      (["student", "lecturer", "admin"] as const).map(async (role) => {
        const context = await browser.newContext({ storageState: authFile(role) });
        await expectToFit(await context.newPage(), pages[role]);
        await context.close();
      }),
    );
  });
});

test.describe("KRS period", () => {
  test.beforeAll(({ browser }) => generatePeriod(browser, "KRS"));
  test.afterAll(({ browser }) => generatePeriod(browser, "Normal"));

  const offering = OFFERINGS[termOfStart(semesterStartFor(jakartaDate(new Date()), PERIOD_WEEK.krs))];
  const nameOf = (code: string) => COURSES.find((course) => course.code === code)!.name.id;
  const [main, retake, improvable] = [offering.main[0], offering.retake, offering.improvable].map(nameOf) as [
    string,
    string,
    string,
  ];

  test("fits every screen and language", async ({ browser }) => {
    test.slow();
    await Promise.all(
      (["student", "lecturer", "admin"] as const).map(async (role) => {
        const context = await browser.newContext({ storageState: authFile(role) });
        const page = await context.newPage();
        const paths = {
          student: ["/student", "/student/krs", "/student/internship?course=mbkm"],
          lecturer: ["/lecturer"],
          admin: ["/admin/krs"],
        }[role];
        if (role === "lecturer") {
          await page.goto("/lecturer/guidance");
          paths.push(
            (await page
              .getByRole("link", { name: /^Periksa KRS/ })
              .first()
              .getAttribute("href"))!,
          );
        }
        await expectToFit(page, paths);
        await context.close();
      }),
    );
  });

  test("a student submits, waits for a full class, and the advisor returns and then approves it", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const [studentContext, lecturerContext, adminContext] = await Promise.all([
      browser.newContext({ storageState: authFile("student") }),
      browser.newContext({ storageState: authFile("lecturer") }),
      browser.newContext({ storageState: authFile("admin") }),
    ]);
    const [student, lecturer, admin] = await Promise.all([
      studentContext.newPage(),
      lecturerContext.newPage(),
      adminContext.newPage(),
    ]);
    const fullClass = nameOf(offering.main.at(-1)!);

    await student.goto("/student");
    await student.getByRole("link", { name: "Isi KRS" }).click();
    await expect(student.getByRole("heading", { level: 1 })).toHaveText("KRS");
    // The failed course is the first one in the list.
    await expect(student.locator("main h2").first()).toHaveText("Wajib mengulang");
    await expect(student.locator("main li").first()).toContainText(retake);
    await expect(student.getByRole("button", { name: `Ganti ke ${main}, kelas B` })).toBeDisabled();
    // Section B, and one class with a queue.
    await expect(student.getByText("Kelas penuh.")).toHaveCount(2);
    await expect(student.getByText(/^Prasyarat belum lulus: /).first()).toBeVisible();

    // What a class is about can be read before choosing it. Section B has no plan yet.
    await expect(student.getByRole("link", { name: `Lihat RPS ${main}, kelas B` })).toHaveCount(0);
    await student.getByRole("link", { name: `Lihat RPS ${main}, kelas A` }).click();
    await expect(student.getByRole("heading", { level: 1 })).toHaveText(`RPS ${main}`);
    await expect(student.getByRole("heading", { name: "Rencana pertemuan" })).toBeVisible();
    await student.getByRole("link", { name: "Kembali ke KRS" }).click();

    const submit = student.getByRole("button", { name: "Ajukan KRS" });
    const chosen = student.locator("#krs-chosen");
    // The registration fee comes first.
    await expect(student.getByText(/^Bayar biaya registrasi Rp/)).toBeVisible();
    await expect(submit).toBeDisabled();
    await student.getByRole("link", { name: "Bayar tagihan" }).click();
    await payBill(student, "Bank Demo B");
    await student.goto("/student/krs");
    await expect(student.getByText(/^Bayar biaya registrasi Rp/)).toHaveCount(0);
    await expect(submit).toBeEnabled();

    // An MBKM takes the place of the KRS until it is withdrawn. In a genap the demo student is in semester 4.
    if (offering === OFFERINGS.ganjil) {
      await student.goto("/student/internship?course=mbkm");
      const apply = student.getByRole("button", { name: "Ajukan MBKM" });
      await apply.click();
      await expect(student.getByText("Pilih jenis kegiatan.")).toBeVisible();
      await student.getByLabel("Jenis kegiatan").selectOption({ index: 1 });
      await student.getByLabel("Tempat").fill("Universitas Contoh Timur");
      await student.getByLabel("Kota atau desa").fill("Kota Contoh");
      await student.getByLabel("Rencana kegiatan").fill("Mengikuti kuliah di kampus tujuan selama satu semester.");
      for (const box of await student.getByRole("checkbox").all()) await box.check();
      await expect(student.getByText(/^\d+ dari 20 SKS$/)).toBeVisible();
      await expect(apply).toBeDisabled();
      for (const box of (await student.getByRole("checkbox").all()).slice(2)) await box.uncheck();
      await expect(student.getByText("6 dari 20 SKS")).toBeVisible();
      await apply.click();
      await expect(student.getByText("Menunggu dosen wali")).toBeVisible();
      await student.goto("/student/krs");
      await expect(student.getByText(/^Pengajuan MBKM Anda di Universitas Contoh Timur/)).toBeVisible();
      await expect(submit).toHaveCount(0);
      await student.getByRole("link", { name: "Buka MBKM" }).click();
      await student.getByRole("button", { name: "Tarik pengajuan" }).click();
      await student
        .getByRole("dialog")
        .or(student.getByRole("alertdialog"))
        .getByRole("button", { name: "Tarik pengajuan" })
        .click();
      await expect(apply).toBeVisible();
      await student.goto("/student/krs");
      await expect(submit).toBeEnabled();
    }

    await student.getByRole("button", { name: `Pilih ${improvable}, kelas A` }).click();
    await expect(chosen.getByText(`Bentrok dengan ${main}.`)).toBeVisible();
    await expect(chosen.locator("[data-slot=mini-week-grid]")).toContainText("Bentrok");
    await expect(submit).toBeDisabled();
    await chosen.getByRole("button", { name: `Batal pilih ${improvable}, kelas A` }).click();
    await expect(submit).toBeEnabled();

    // The button stays in view on a laptop, however many classes are chosen.
    await expect(submit).toBeInViewport({ ratio: 1 });

    const before = Number((await chosen.getByText(/^\d+ dari 24 SKS$/).textContent())!.split(" ")[0]);
    await student.getByRole("button", { name: `Pilih ${retake}, kelas A` }).click();
    await expect(chosen.getByText(`${before + 3} dari 24 SKS`)).toBeVisible();
    await expect(student.getByText("Tersimpan sebagai draf").first()).toBeVisible();
    await student.reload();
    await expect(chosen.getByText(`${before + 3} dari 24 SKS`)).toBeVisible();

    // Two others are in the queue already. A place can be given up and taken again.
    const row = student.getByRole("listitem").filter({ hasText: fullClass });
    await student.getByRole("button", { name: `Masuk antrean ${fullClass}, kelas A` }).click();
    await expect(row.getByText("Anda di urutan 3 dari 3 dalam antrean.")).toBeVisible();
    await student.getByRole("button", { name: `Keluar dari antrean ${fullClass}, kelas A` }).click();
    await expect(row.getByText("2 mahasiswa mengantre.")).toBeVisible();

    const send = async () => {
      await submit.click();
      await student.getByRole("alertdialog").getByRole("button", { name: "Ajukan KRS" }).click();
      await expect(student.getByText(/^KRS Anda menunggu persetujuan/)).toBeVisible();
      await expect(submit).toHaveCount(0);
    };
    await send();

    await lecturer.goto("/lecturer");
    await lecturer.getByRole("link", { name: "Periksa KRS" }).click();
    await lecturer.getByRole("link", { name: "Periksa KRS Raka Pratama" }).click();
    await expect(lecturer.getByRole("cell", { name: "Mengulang" })).toBeVisible();
    await lecturer.getByRole("button", { name: "Tolak KRS" }).click();
    const dialog = lecturer.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Tolak KRS" }).click();
    await expect(dialog.getByText("Tulis alasan agar mahasiswa tahu")).toBeVisible();
    await dialog.getByLabel("Catatan untuk mahasiswa").fill("Tambah satu kelas lagi");
    await dialog.getByRole("button", { name: "Tolak KRS" }).click();
    await expect(lecturer.getByText("Ditolak", { exact: true })).toBeVisible();

    await student.reload();
    await expect(student.getByText("Tambah satu kelas lagi")).toBeVisible();
    await send();

    // A submitted KRS can still join a queue, and gets its seat when there are more.
    await student.getByRole("button", { name: `Masuk antrean ${fullClass}, kelas A` }).click();
    await expect(student.getByText("Anda di urutan 3 dari 3 dalam antrean.")).toBeVisible();
    await lecturer.reload();
    await expect(lecturer.getByText(`${fullClass} kelas A, urutan 3 dari 3`)).toBeVisible();

    await admin.goto("/admin/classes");
    await admin.getByLabel("Pilih program studi").selectOption({ label: "Informatika" });
    const classRow = admin.getByRole("row").filter({ hasText: fullClass });
    await expect(classRow.getByText("3 mahasiswa mengantre.")).toBeVisible();
    await classRow.getByRole("button", { name: /^Ubah/ }).click();
    const seats = admin.getByRole("dialog").getByLabel("Kursi");
    await seats.fill(String(Number(await seats.inputValue()) + 3));
    await admin
      .getByRole("dialog")
      .getByRole("button", { name: /^Simpan/ })
      .click();
    // While the dialog is open the rows behind it are hidden, so they would seem to say nothing.
    await expect(admin.getByRole("dialog")).toHaveCount(0);
    await expect(classRow.getByText(/mengantre/)).toHaveCount(0);

    await student.reload();
    await expect(student.getByRole("cell", { name: fullClass })).toBeVisible();
    await expect(student.getByRole("heading", { name: "Antrean kelas penuh" })).toHaveCount(0);
    await student.goto("/student/notifications");
    await expect(student.getByText(`Anda mendapat kursi di ${fullClass} kelas A dari antrean.`)).toBeVisible();
    await student.goto("/student/krs");

    await lecturer.reload();
    await lecturer.getByRole("button", { name: "Setujui KRS" }).click();
    await dialog.getByRole("button", { name: "Setujui KRS" }).click();
    await expect(lecturer.getByText("Disetujui", { exact: true })).toBeVisible();
    await expect(lecturer.getByRole("button", { name: /Setujui|Tolak/ })).toHaveCount(0);

    await student.reload();
    await expect(student.getByText(/^KRS Anda sudah disetujui/)).toBeVisible();
    await student.getByRole("link", { name: "Buka jadwal" }).click();
    const monday = mondayOf(addDays(jakartaDate(new Date()), 7));
    await student.goto(`/student/schedule?date=${monday}`);
    await expect(student.getByRole("link", { name: new RegExp(retake) }).first()).toBeVisible();
    // The approval also brings the bill for the SKS.
    await student.goto("/student/payments");
    await expect(student.getByRole("link", { name: /^Bayar tagihan: Biaya SKS/ })).toBeVisible();
    await Promise.all([studentContext.close(), lecturerContext.close(), adminContext.close()]);
  });
});
