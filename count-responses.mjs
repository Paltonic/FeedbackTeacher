// Count the feedback responses already in Firestore, per teacher.
// Reads the database directly with the service account in .env.local — nothing to deploy.
//
// Usage (from the project root):
//   npm run count                               → table: every teacher, responses received vs expected
//   npm run count -- --teacher "Noah Sensei"    → also lists that teacher's students who have NOT filled yet
//   npm run count -- --csv                      → same table as CSV (paste into Excel / Sheets)
//
// "Valid" = the student is in that class's list, the teacher teaches that class,
// and it is not a second response for the same student + teacher.
// Dummy responses (from `npm run seed:dummy`) are skipped and reported separately.
// Expected numbers come from lib/class-teachers.ts and lib/s2-tracks.ts (same as /results/check).

import { readFileSync } from "node:fs";

// ---------- args ----------
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : null;
};
const ONLY_TEACHER = arg("teacher");
const CSV = args.includes("--csv");
const FROM_JSON = arg("from-json"); // testing only: read responses from a JSON file instead of Firestore

// ---------- helpers ----------
const key = (v) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const same = (a, b) => key(a) === key(b);
const inList = (list, v) => list.some((x) => same(x, v));
const sortId = (a, b) => a.localeCompare(b, "id", { numeric: true, sensitivity: "base" });

// ---------- class → teachers (read from the TypeScript source so there is one list only) ----------
function readClassTeachers() {
  const src = readFileSync("lib/class-teachers.ts", "utf8");
  const body = src.match(/CLASS_TEACHERS[^=]*=\s*(\{[\s\S]*?\n\});/);
  if (!body) throw new Error("Could not read CLASS_TEACHERS from lib/class-teachers.ts");
  return JSON.parse(body[1].replace(/,(\s*[\]}])/g, "$1"));
}
function readS2() {
  let src = "";
  try {
    src = readFileSync("lib/s2-tracks.ts", "utf8");
  } catch {
    // file not added yet → Term 2 defaults (same as lib/s2-tracks.ts)
    return { sciOnly: ["Febry Sensei", "Rifki Sensei"], socOnly: ["Alda Sensei"], socStudents: [], sciSize: 9, socSize: 1 };
  }
  const list = (name) => {
    const m = src.match(new RegExp(`${name}[^=]*=\\s*(\\[[^\\]]*\\])`));
    return m ? JSON.parse(m[1].replace(/,(\s*\])/g, "$1")) : [];
  };
  const num = (name, d) => Number(src.match(new RegExp(`${name}\\s*=\\s*(\\d+)`))?.[1] ?? d);
  return {
    sciOnly: list("S2_SCI_ONLY_TEACHERS"),
    socOnly: list("S2_SOC_ONLY_TEACHERS"),
    socStudents: list("S2_SOC_STUDENTS").filter((n) => key(n)),
    sciSize: num("S2_SCI_SIZE", 9),
    socSize: num("S2_SOC_SIZE", 1),
  };
}

const CLASS_TEACHERS = readClassTeachers();
const CLASSES = Object.keys(CLASS_TEACHERS);
const S2 = readS2();

// ---------- data ----------
let db = null;
if (!FROM_JSON) {
  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
    console.error("❌ Env vars not found. Run with:  npm run count   (it loads .env.local)");
    process.exit(1);
  }
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  initializeApp({
    credential: cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    }),
  });
  db = getFirestore();
}

async function loadMaster() {
  if (db) {
    try {
      const snap = await db.collection("settings").doc("master").get();
      const d = snap.data();
      if (d?.students?.length && d?.teachers?.length) return d;
      console.warn("⚠  settings/master is empty — using data/master-data.json");
    } catch (e) {
      console.warn(`⚠  Could not read settings/master (${e.message}) — using data/master-data.json`);
    }
  }
  return JSON.parse(readFileSync("data/master-data.json", "utf8"));
}

async function loadResponses() {
  if (FROM_JSON) return JSON.parse(readFileSync(FROM_JSON, "utf8"));
  // only who / class / teacher — never the answers
  const snap = await db.collection("feedback").select("name", "class", "teacherName", "createdAt", "isDummy").get();
  return snap.docs.map((d) => ({
    id: d.id,
    name: d.get("name"),
    class: d.get("class"),
    teacherName: d.get("teacherName"),
    createdAt: d.get("createdAt")?.toDate?.()?.toISOString() ?? null,
    isDummy: d.get("isDummy") === true,
  }));
}

const master = await loadMaster();
const all = await loadResponses();
const responses = all.filter((r) => !r.isDummy);
const dummies = all.length - responses.length;

const roster = Object.fromEntries(
  CLASSES.map((c) => [c, (master.students ?? []).filter((s) => same(s.class, c)).map((s) => String(s.name).trim()).sort(sortId)])
);
const teachersOf = (cls) => CLASS_TEACHERS[CLASSES.find((c) => same(c, cls))] ?? [];

// ---------- check each response (oldest first: the first of a duplicate pair counts) ----------
responses.sort((a, b) => String(a.createdAt ?? "9999").localeCompare(String(b.createdAt ?? "9999")));
const seen = new Set();
const filled = new Map(); // teacher|class → Set(student)
const problems = [];

for (const r of responses) {
  const why = [];
  const cls = CLASSES.find((c) => same(c, r.class));
  const student = cls ? roster[cls].find((n) => same(n, r.name)) : null;
  if (!cls) why.push(`class "${r.class}" is not in the feedback`);
  else if (!student) {
    const other = (master.students ?? []).find((s) => same(s.name, r.name));
    why.push(other ? `student is in ${other.class}, not ${cls}` : `student not in ${cls} list`);
  }
  if (!inList(master.teachers ?? [], r.teacherName)) why.push(`unknown teacher`);
  else if (cls && !inList(teachersOf(cls), r.teacherName)) why.push(`${r.teacherName} does not teach ${cls}`);
  if (cls === "S2" && student && S2.socStudents.length) {
    const soc = inList(S2.socStudents, student);
    if (soc && inList(S2.sciOnly, r.teacherName)) why.push("S2 Soc student, teacher is S2 Sci only");
    if (!soc && inList(S2.socOnly, r.teacherName)) why.push("S2 Sci student, teacher is S2 Soc only");
  }
  const dk = `${key(r.class)}|${key(r.name)}|${key(r.teacherName)}`;
  if (seen.has(dk)) why.push("duplicate");
  seen.add(dk);

  if (why.length) {
    problems.push({ ...r, why });
    continue;
  }
  const fk = `${key(r.teacherName)}|${cls}`;
  if (!filled.has(fk)) filled.set(fk, new Set());
  filled.get(fk).add(student);
}

// ---------- per teacher ----------
const teachers = [...new Set(Object.values(CLASS_TEACHERS).flat())].sort(sortId);
const rows = teachers.map((t) => {
  let expected = 0;
  let received = 0;
  const missing = [];
  let over = 0;
  for (const cls of CLASSES.filter((c) => inList(CLASS_TEACHERS[c], t))) {
    let list = roster[cls];
    let exp = list.length;
    let label = cls;
    if (cls === "S2" && inList(S2.sciOnly, t)) {
      label = "S2 Sci";
      if (S2.socStudents.length) list = list.filter((n) => !inList(S2.socStudents, n)), (exp = list.length);
      else exp = Math.min(S2.sciSize, list.length);
    } else if (cls === "S2" && inList(S2.socOnly, t)) {
      label = "S2 Soc";
      if (S2.socStudents.length) list = list.filter((n) => inList(S2.socStudents, n)), (exp = list.length);
      else exp = Math.min(S2.socSize, list.length);
    }
    const got = filled.get(`${key(t)}|${cls}`) ?? new Set();
    expected += exp;
    received += got.size;
    const notYet = list.filter((n) => !got.has(n));
    if (got.size > exp) over += got.size - exp; // e.g. the S2 Soc student filled for an S2-Sci-only teacher
    if (got.size < exp) missing.push({ label, count: exp - got.size, names: notYet, exact: notYet.length === exp - got.size });
  }
  const bad = problems.filter((p) => same(p.teacherName, t)).length;
  received -= over;
  return { t, over, received, expected, left: Math.max(0, expected - received), pct: expected ? Math.round((received / expected) * 100) : 0, bad, missing };
});

// ---------- output ----------
const totExp = rows.reduce((n, r) => n + r.expected, 0);
const totRec = rows.reduce((n, r) => n + r.received, 0);

if (CSV) {
  console.log("Teacher,Received (valid),Expected,Not yet,%,Problem responses");
  for (const r of rows) console.log(`"${r.t}",${r.received},${r.expected},${r.left},${r.pct},${r.bad}`);
  console.log(`"TOTAL",${totRec},${totExp},${totExp - totRec},${totExp ? Math.round((totRec / totExp) * 100) : 0},${problems.length}`);
  process.exit(0);
}

const W = Math.max(...rows.map((r) => r.t.length), 7);
const bar = (p) => "█".repeat(Math.round(p / 10)).padEnd(10, "·");
console.log(`\nFeedback responses per teacher · ${new Date().toLocaleString("id-ID")}\n`);
console.log(`${"Teacher".padEnd(W)}  Got / Exp  Not yet   Progress        Problems`);
console.log("─".repeat(W + 50));
for (const r of rows) {
  const status = r.left === 0 ? " ✓" : "";
  console.log(
    `${r.t.padEnd(W)}  ${String(r.received).padStart(3)} / ${String(r.expected).padEnd(3)}  ${String(r.left).padStart(7)}   ${bar(r.pct)} ${String(r.pct).padStart(3)}%${status.padEnd(3)} ${r.bad ? `⚠ ${r.bad}` : ""}${r.over ? ` ⚠ ${r.over} extra S2 (not counted)` : ""}`
  );
}
console.log("─".repeat(W + 50));
console.log(`${"TOTAL".padEnd(W)}  ${String(totRec).padStart(3)} / ${totExp}  ${String(totExp - totRec).padStart(6)}   ${totExp ? Math.round((totRec / totExp) * 100) : 0}%`);
console.log(`\nDocuments in Firestore: ${all.length}  (valid ${totRec} · problems ${problems.length}${dummies ? ` · dummy ${dummies} skipped` : ""})`);
console.log(`Teachers complete: ${rows.filter((r) => r.left === 0).length} / ${rows.length}`);

if (problems.length) {
  console.log(`\n⚠  ${problems.length} response(s) NOT counted:`);
  for (const p of problems) console.log(`   - ${p.name} (${p.class}) → ${p.teacherName}: ${p.why.join("; ")}   [id ${p.id}]`);
}

if (ONLY_TEACHER) {
  const r = rows.find((x) => same(x.t, ONLY_TEACHER));
  if (!r) console.log(`\n❌ Teacher "${ONLY_TEACHER}" not found. Use the exact name, e.g. "Noah Sensei".`);
  else if (!r.missing.length) console.log(`\n✓ ${r.t}: every student has filled.`);
  else {
    console.log(`\nNot filled yet for ${r.t}:`);
    for (const m of r.missing) {
      const note = m.exact ? "" : `  (list = all S2 students; only ${m.count} still need to fill)`;
      console.log(`  ${m.label} — ${m.count} left${note}`);
      for (const n of m.names) console.log(`     · ${n}`);
    }
  }
}
console.log("");
process.exit(0);
