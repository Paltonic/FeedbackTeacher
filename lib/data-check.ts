// Data check: does every response in Firestore come from a student who really
// belongs to that teacher? Pure logic (no Firestore here) so it is easy to test.
//
// Rules used:
//   • the class must take part in the feedback        (lib/class-teachers.ts)
//   • the student must be in that class's student list (settings/master or data/master-data.json)
//   • the teacher must teach that class                (lib/class-teachers.ts)
//   • S2 teachers rated by only S2 Sci or only S2 Soc  (lib/s2-tracks.ts)
//   • only one response per student per teacher

import type { MasterData, Student } from "@/lib/master-types";
import { ALLOWED_CLASSES, CLASS_TEACHERS, teachersForClass } from "@/lib/class-teachers";
import {
  S2_SCI_ONLY_TEACHERS,
  S2_SOC_ONLY_TEACHERS,
  S2_SOC_STUDENTS,
  S2_SCI_SIZE,
  S2_SOC_SIZE,
} from "@/lib/s2-tracks";

/** Only who/which class/which teacher — never the answers. */
export type ResponseIdentity = {
  id: string;
  name: string;
  class: string;
  teacherName: string;
  createdAt: string | null;
};

export type IssueCode =
  | "UNKNOWN_CLASS"
  | "UNKNOWN_STUDENT"
  | "UNKNOWN_TEACHER"
  | "WRONG_TEACHER"
  | "WRONG_S2_TRACK"
  | "DUPLICATE";

export type Issue = { code: IssueCode; message: string };

export type CheckedResponse = ResponseIdentity & { issues: Issue[] };

export type ClassCheck = {
  class: string;
  label: string; // "P4A", "S2 Sci", "S2 Soc", "S2 (Sci + Soc)"
  expected: number;
  filled: string[]; // students with a valid response
  missing: string[]; // students on the roster without a response
  missingCount: number; // expected − filled (can differ from missing.length for S2 when the Soc student is unknown)
  over: number; // more valid responses than expected
  note?: string;
};

export type TeacherStatus = "complete" | "incomplete" | "over" | "none";

export type TeacherCheck = {
  teacherName: string;
  expected: number;
  received: number; // valid responses only
  invalid: number; // responses for this teacher that failed a rule
  status: TeacherStatus;
  classes: ClassCheck[];
};

export type ClassMatrix = {
  class: string;
  teachers: string[];
  students: { name: string; done: string[] }[];
};

export type DataCheckReport = {
  generatedAt: string;
  s2SocKnown: boolean;
  totals: {
    responses: number;
    valid: number;
    invalid: number;
    expected: number;
    teachers: number;
    teachersComplete: number;
  };
  problems: CheckedResponse[]; // newest first
  teachers: TeacherCheck[];
  classes: ClassMatrix[];
};

const key = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const same = (a: unknown, b: unknown) => key(a) === key(b);
const sortId = (a: string, b: string) => a.localeCompare(b, "id", { numeric: true, sensitivity: "base" });
const inList = (list: string[], v: string) => list.some((x) => same(x, v));

export function buildDataCheck(master: MasterData, responses: ResponseIdentity[]): DataCheckReport {
  const s2SocKnown = S2_SOC_STUDENTS.some((n) => key(n));

  // ---- rosters ----
  const roster = new Map<string, Student[]>();
  for (const cls of ALLOWED_CLASSES) {
    roster.set(cls, master.students.filter((s) => same(s.class, cls)));
  }
  const canonicalClass = (c: string) => ALLOWED_CLASSES.find((x) => same(x, c));
  const isSocStudent = (name: string) => inList(S2_SOC_STUDENTS, name);

  // ---- 1. check each response (oldest first, so the first of a duplicate pair stays valid) ----
  const ordered = [...responses].sort(
    (a, b) => (a.createdAt ?? "9999").localeCompare(b.createdAt ?? "9999") || a.id.localeCompare(b.id)
  );
  const seen = new Set<string>();
  const checked: CheckedResponse[] = [];

  for (const r of ordered) {
    const issues: Issue[] = [];
    const cls = canonicalClass(r.class);
    const student = cls ? roster.get(cls)!.find((s) => same(s.name, r.name)) : undefined;

    if (!cls) {
      issues.push({ code: "UNKNOWN_CLASS", message: `Kelas "${r.class}" tidak ikut feedback Term 2.` });
    } else if (!student) {
      const elsewhere = master.students.find((s) => same(s.name, r.name));
      issues.push({
        code: "UNKNOWN_STUDENT",
        message: elsewhere
          ? `${r.name} tidak ada di daftar ${cls} — terdaftar di kelas ${elsewhere.class}.`
          : `${r.name} tidak ada di daftar murid ${cls}.`,
      });
    }

    if (!inList(master.teachers, r.teacherName)) {
      issues.push({ code: "UNKNOWN_TEACHER", message: `"${r.teacherName}" tidak ada di daftar guru.` });
    } else if (cls && !inList(teachersForClass(cls), r.teacherName)) {
      issues.push({ code: "WRONG_TEACHER", message: `${r.teacherName} tidak mengajar ${cls}.` });
    }

    if (cls === "S2" && student && s2SocKnown) {
      const soc = isSocStudent(student.name);
      if (soc && inList(S2_SCI_ONLY_TEACHERS, r.teacherName)) {
        issues.push({ code: "WRONG_S2_TRACK", message: `${student.name} murid S2 Soc, tapi ${r.teacherName} hanya dinilai S2 Sci.` });
      }
      if (!soc && inList(S2_SOC_ONLY_TEACHERS, r.teacherName)) {
        issues.push({ code: "WRONG_S2_TRACK", message: `${student.name} murid S2 Sci, tapi ${r.teacherName} hanya dinilai S2 Soc.` });
      }
    }

    const dupKey = `${key(r.class)}|${key(r.name)}|${key(r.teacherName)}`;
    if (seen.has(dupKey)) {
      issues.push({ code: "DUPLICATE", message: `Respon ganda — ${r.name} sudah pernah menilai ${r.teacherName}.` });
    }
    seen.add(dupKey);

    checked.push({ ...r, issues });
  }

  // valid responses → teacher|class → set of canonical student names
  const filledMap = new Map<string, Set<string>>();
  const invalidByTeacher = new Map<string, number>();
  for (const r of checked) {
    if (r.issues.length) {
      invalidByTeacher.set(key(r.teacherName), (invalidByTeacher.get(key(r.teacherName)) ?? 0) + 1);
      continue;
    }
    const cls = canonicalClass(r.class)!;
    const name = roster.get(cls)!.find((s) => same(s.name, r.name))!.name;
    const k = `${key(r.teacherName)}|${cls}`;
    if (!filledMap.has(k)) filledMap.set(k, new Set());
    filledMap.get(k)!.add(name);
  }
  const filledFor = (teacher: string, cls: string) => filledMap.get(`${key(teacher)}|${cls}`) ?? new Set<string>();

  // ---- 2. per teacher ----
  const allTeachers = [...new Set(Object.values(CLASS_TEACHERS).flat())].sort(sortId);

  const teachers: TeacherCheck[] = allTeachers.map((teacher) => {
    const classes: ClassCheck[] = ALLOWED_CLASSES.filter((c) => inList(teachersForClass(c), teacher)).map((cls) => {
      let list = roster.get(cls)!.map((s) => s.name);
      let expected = list.length;
      let label = cls;
      let note: string | undefined;

      if (cls === "S2") {
        const sciOnly = inList(S2_SCI_ONLY_TEACHERS, teacher);
        const socOnly = inList(S2_SOC_ONLY_TEACHERS, teacher);
        if (sciOnly) {
          label = "S2 Sci";
          if (s2SocKnown) {
            list = list.filter((n) => !isSocStudent(n));
            expected = list.length;
          } else {
            expected = Math.min(S2_SCI_SIZE, list.length);
            note = `Hanya ${expected} dari ${list.length} murid S2 yang mengisi (1 murid S2 Soc tidak ikut). Nama murid S2 Soc belum diatur di lib/s2-tracks.ts.`;
          }
        } else if (socOnly) {
          label = "S2 Soc";
          if (s2SocKnown) {
            list = list.filter((n) => isSocStudent(n));
            expected = list.length;
          } else {
            expected = Math.min(S2_SOC_SIZE, list.length);
            note = `Hanya ${expected} murid S2 Soc yang mengisi. Nama murid S2 Soc belum diatur di lib/s2-tracks.ts, jadi yang dicek hanya jumlahnya.`;
          }
        } else {
          label = "S2 (Sci + Soc)";
        }
      }

      const filledSet = filledFor(teacher, cls);
      const filled = list.filter((n) => filledSet.has(n));
      const missing = list.filter((n) => !filledSet.has(n));
      return {
        class: cls,
        label,
        expected,
        filled,
        missing,
        missingCount: Math.max(0, expected - filled.length),
        over: Math.max(0, filled.length - expected),
        note,
      };
    });

    const expected = classes.reduce((n, c) => n + c.expected, 0);
    const received = classes.reduce((n, c) => n + c.filled.length, 0);
    const over = classes.some((c) => c.over > 0);
    const status: TeacherStatus = received === 0 ? "none" : over ? "over" : received >= expected ? "complete" : "incomplete";

    return { teacherName: teacher, expected, received, invalid: invalidByTeacher.get(key(teacher)) ?? 0, status, classes };
  });

  // ---- 3. per class matrix (student × teacher) ----
  const classes: ClassMatrix[] = ALLOWED_CLASSES.map((cls) => {
    const classTeachers = teachersForClass(cls);
    return {
      class: cls,
      teachers: classTeachers,
      students: roster.get(cls)!.map((s) => ({
        name: s.name,
        done: classTeachers.filter((t) => filledFor(t, cls).has(s.name)),
      })),
    };
  });

  const problems = checked.filter((r) => r.issues.length).reverse();
  const valid = checked.length - problems.length;

  return {
    generatedAt: new Date().toISOString(),
    s2SocKnown,
    totals: {
      responses: checked.length,
      valid,
      invalid: problems.length,
      expected: teachers.reduce((n, t) => n + t.expected, 0),
      teachers: teachers.length,
      teachersComplete: teachers.filter((t) => t.status === "complete").length,
    },
    problems,
    teachers,
    classes,
  };
}
