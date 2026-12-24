import { expect, test, type Browser, type Page, type Request } from "@playwright/test";

import { addDays, atJakarta, jakartaDate, mondayOf } from "@/lib/academic/dates";
import { semesterStartFor, termOfStart } from "@/lib/academic/semester";
import { COURSES, OFFERINGS } from "@/lib/demo/curriculum";
import { PERIOD_WEEK } from "@/lib/demo/periods";

import { authFile, chooseLanguage, layoutProblems, LOCALES } from "./helpers";

// These tests replace the demo data, so they run one after another.
test.describe.configure({ mode: "serial" });

const isAction = (request: Request) => request.method() === "POST" && Boolean(request.headers()["next-action"]);
const generatedAt = (page: Page) => page.getByRole("definition").nth(1).textContent();

async function replaceData(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  const sent = page.waitForRequest(isAction);
  await page.getByRole("alertdialog").getByRole("button", { name: button }).click();
  return sent;
}

test("only the owner can replace the data, even by copying the owner's request", async ({ browser }) => {
  const ownerContext = await browser.newContext({ storageState: authFile("owner") });
  const owner = await ownerContext.newPage();
  await owner.goto("/admin/demo");

  await owner.getByRole("radio", { name: /^KRS/ }).check();
  const generate = await replaceData(owner, "Buat Data Demo");
  await expect(owner.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: 20_000 });
  await expect(owner.getByRole("definition").first()).toHaveText("KRS");

  const reset = await replaceData(owner, "Reset Data Demo");
  await expect(owner.getByText("Data demo sudah direset.")).toBeVisible({ timeout: 20_000 });
  await expect(owner.getByRole("definition").first()).toHaveText("KRS");

  const visitorContext = await browser.newContext({ storageState: authFile("admin") });
  const visitor = await visitorContext.newPage();
  await visitor.goto("/admin/demo");
  await expect(visitor.getByText("Hanya pemilik Semesta")).toBeVisible();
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
  await expect(owner.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: 20_000 });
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
  await dialog.getByLabel("Hari").selectOption({ label: "Minggu" });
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

  await test.step("scores stay hidden until they are published", async () => {
    await lecturer.page.goto(`/lecturer/classes/${shared}?tab=assignments`);
    const waiting = lecturer.page.getByRole("listitem").filter({ hasText: /[1-9]\d* belum dinilai/ });
    // The one that is due today cannot be published yet, so take the older one.
    const link = waiting.getByRole("link").last();
    const href = (await link.getAttribute("href"))!;
    await link.click();
    await lecturer.page.getByRole("button", { name: "Beri nilai Raka Pratama" }).click();
    await dialog.getByLabel("Nilai").fill("101");
    await dialog.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(dialog.getByText("Isi angka dari 0 sampai 100.")).toBeVisible();
    await dialog.getByLabel("Nilai").fill("87,5");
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
    await expect(student.page.getByText("87,5 dari 100")).toBeVisible();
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

test.describe("KRS period", () => {
  const generate = async (browser: Browser, period: "KRS" | "Normal") => {
    const context = await browser.newContext({ storageState: authFile("owner") });
    const page = await context.newPage();
    await page.goto("/admin/demo");
    await page.getByRole("radio", { name: new RegExp(`^${period}`) }).check();
    await replaceData(page, "Buat Data Demo");
    await expect(page.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: 20_000 });
    await context.close();
  };
  test.beforeAll(({ browser }) => generate(browser, "KRS"));
  test.afterAll(({ browser }) => generate(browser, "Normal"));

  const offering = OFFERINGS[termOfStart(semesterStartFor(jakartaDate(new Date()), PERIOD_WEEK.krs))];
  const nameOf = (code: string) => COURSES.find((course) => course.code === code)!.name.id;
  const [main, retake, improvable] = [offering.main[0], offering.retake, offering.improvable].map(nameOf) as [
    string,
    string,
    string,
  ];

  test("fits every screen and language", async ({ browser }) => {
    test.slow();
    const sizes = [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];
    await Promise.all(
      (["student", "lecturer", "admin"] as const).map(async (role) => {
        const context = await browser.newContext({ storageState: authFile(role) });
        const page = await context.newPage();
        const paths = { student: ["/student", "/student/krs"], lecturer: ["/lecturer"], admin: ["/admin/krs"] }[role];
        if (role === "lecturer") {
          await page.goto("/lecturer/guidance");
          paths.push(
            (await page
              .getByRole("link", { name: /^Periksa KRS/ })
              .first()
              .getAttribute("href"))!,
          );
        }
        for (const path of paths) {
          for (const locale of LOCALES) {
            await chooseLanguage(page, locale);
            await page.goto(path);
            await expect(page.locator(`html[lang^="${locale}"]`)).toBeAttached();
            for (const size of sizes) {
              await page.setViewportSize(size);
              await expect
                .poll(() => layoutProblems(page), { message: `${path} ${locale} ${size.width}`, timeout: 3000 })
                .toEqual([]);
            }
          }
        }
        await context.close();
      }),
    );
  });

  test("a student submits, the advisor returns it with a note, and then approves it", async ({ browser }) => {
    test.slow();
    const [studentContext, lecturerContext] = await Promise.all([
      browser.newContext({ storageState: authFile("student") }),
      browser.newContext({ storageState: authFile("lecturer") }),
    ]);
    const [student, lecturer] = await Promise.all([studentContext.newPage(), lecturerContext.newPage()]);

    await student.goto("/student");
    await student.getByRole("link", { name: "Isi KRS" }).click();
    await expect(student.getByRole("heading", { level: 1 })).toHaveText("KRS");
    // The failed course is the first one in the list.
    await expect(student.locator("main h2").first()).toHaveText("Wajib mengulang");
    await expect(student.locator("main li").first()).toContainText(retake);
    await expect(student.getByRole("button", { name: `Ganti ke ${main}, kelas B` })).toBeDisabled();
    await expect(student.getByText("Kelas penuh.")).toBeVisible();
    await expect(student.getByText(/^Prasyarat belum lulus: /).first()).toBeVisible();

    const submit = student.getByRole("button", { name: "Ajukan KRS" });
    const chosen = student.locator("#krs-chosen");
    await expect(submit).toBeEnabled();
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
    await Promise.all([studentContext.close(), lecturerContext.close()]);
  });
});
