// Lifesum weekly CSV exporter. Zero dependencies, run with: bun export.ts
// Bun loads .env from the working directory automatically.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

function env(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const credentials = {
  email: env("LIFESUM_EMAIL"),
  password: env("LIFESUM_PASSWORD"),
};
const outDir = env("LIFESUM_OUT_DIR", "./exports");
const startMonday = parseDate(env("LIFESUM_START_DATE", "2022-05-23"));

const API = "https://api.lifesum.com";
let accessToken: string | null = null;

async function login(): Promise<string> {
  const res = await fetch(`${API}/gatekeeper/v1/login/lifesum`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  const token = res.ok ? (await res.json()).access_token : null;
  if (!token) throw new Error(`Login failed (HTTP ${res.status})`);
  return token;
}

async function exportCsv(monday: string, retried = false): Promise<string> {
  accessToken ??= await login();
  const res = await fetch(`${API}/food-tracker/v1/export/week/${monday}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 && !retried) {
    accessToken = null; // token expired, log in again once
    return exportCsv(monday, true);
  }
  if (!res.ok) throw new Error(`Export of week ${monday} failed (HTTP ${res.status})`);
  return res.text();
}

/** Parses YYYY-MM-DD as a local date. */
function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Formats a date as local YYYY-MM-DD. */
function toISODate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getISOWeek(date: Date): { week: number; year: number } {
  const temp = new Date(date);
  temp.setHours(0, 0, 0, 0);
  // The Thursday of the week determines the ISO year
  temp.setDate(temp.getDate() + 3 - ((temp.getDay() + 6) % 7));
  const year = temp.getFullYear();
  const firstThursday = new Date(year, 0, 4);
  const week = 1 + Math.round((temp.getTime() - firstThursday.getTime()) / 604800000);
  return { week, year };
}

/** All Mondays from startMonday up to, but excluding, the current week. */
function completedWeeks(start: Date, now = new Date()): Date[] {
  const weeks: Date[] = [];
  const current = new Date(start);
  current.setHours(0, 0, 0, 0);
  while (current <= now) {
    weeks.push(new Date(current));
    current.setDate(current.getDate() + 7);
  }
  weeks.pop(); // exclude current week
  return weeks;
}

const weeks = completedWeeks(startMonday);
if (weeks.length === 0) {
  console.log("No completed weeks to export.");
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
console.log(
  `Running export from ${toISODate(weeks[0])} to and including ${toISODate(weeks.at(-1)!)}`,
);

for (const monday of weeks) {
  const { week, year } = getISOWeek(monday);
  const filename = join(outDir, `${year}-${String(week).padStart(2, "0")}.csv`);
  if (await Bun.file(filename).exists()) {
    console.log(`Skipping because it already exists: ${filename}`);
    continue;
  }
  console.log(`Downloading into ${filename}`);
  await Bun.write(filename, await exportCsv(toISODate(monday)));
}
