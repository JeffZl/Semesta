// Runs the development server on HTTPS, because phones only open the camera on a secure page:
//   node scripts/dev-phone.mjs [--port 3000]
// The certificate is made here, for this computer's addresses only, and nothing is installed. The phone
// therefore shows a warning the first time.
import { execFileSync, spawn } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { ownAddresses } from "./lib/addresses.mjs";

const FOLDER = "certificates";
const KEY = `${FOLDER}/phone-key.pem`;
const CERT = `${FOLDER}/phone.pem`;
const DAYS = 90;

const addresses = ownAddresses();
const port = process.argv[process.argv.indexOf("--port") + 1] ?? "";
const chosenPort = /^\d+$/.test(port) ? port : "3000";

function isUsable() {
  if (!existsSync(KEY) || !existsSync(CERT)) return false;
  const certificate = new X509Certificate(readFileSync(CERT));
  return Date.parse(certificate.validTo) > Date.now() && addresses.every((address) => certificate.checkIP(address));
}

function makeCertificate() {
  mkdirSync(FOLDER, { recursive: true });
  const names = ["DNS:localhost", ...["127.0.0.1", ...addresses].map((address) => `IP:${address}`)];
  const options = [
    ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", String(DAYS)],
    ["-keyout", KEY, "-out", CERT, "-subj", "/CN=Semesta development"],
    ["-addext", `subjectAltName=${names.join(",")}`, "-addext", "extendedKeyUsage=serverAuth"],
  ].flat();
  // Git for Windows brings openssl along, but does not always put it on the path.
  for (const program of [
    "openssl",
    "C:/Program Files/Git/mingw64/bin/openssl.exe",
    "C:/Program Files/Git/usr/bin/openssl.exe",
  ]) {
    try {
      execFileSync(program, options, { stdio: "ignore" });
      return;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  throw new Error("openssl was not found. Install Git for Windows, or put openssl on the path.");
}

if (!isUsable()) makeCertificate();
console.log("Open one of these on the phone, on the same Wi-Fi, and accept the certificate warning:");
for (const address of addresses.filter((found) => !found.startsWith("169.254."))) {
  console.log(`  https://${address}:${chosenPort}`);
}
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const https = ["--experimental-https", "--experimental-https-key", KEY, "--experimental-https-cert", CERT];
spawn(process.execPath, [next, "dev", "--port", chosenPort, ...https], { stdio: "inherit" }).on("exit", (code) =>
  process.exit(code ?? 1),
);
