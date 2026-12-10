"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getDataCheck } from "@/app/actions/getDataCheck";
import type { DataCheckReport, TeacherCheck, TeacherStatus } from "@/lib/data-check";
import { isStaleDeployError, reloadForNewDeploy } from "@/lib/stale-deploy";
import { S2_SCI_ONLY_TEACHERS, S2_SOC_ONLY_TEACHERS } from "@/lib/s2-tracks";

type Tab = "problems" | "teachers" | "classes";

const STATUS: Record<TeacherStatus, { label: string; cls: string }> = {
  complete: { label: "Lengkap", cls: "dc-chip-ok" },
  incomplete: { label: "Belum lengkap", cls: "dc-chip-warn" },
  over: { label: "Melebihi", cls: "dc-chip-bad" },
  none: { label: "Belum ada", cls: "dc-chip-none" },
};

const short = (t: string) => t.replace(/\s*Sensei$/i, "");
const fmtTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";
const pct = (a: number, b: number) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);

export default function DataCheckView() {
  const [report, setReport] = useState<DataCheckReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("problems");

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getDataCheck()
      .then((r) => {
        setReport(r);
        if (r.problems.length === 0) setTab((t) => (t === "problems" ? "teachers" : t));
      })
      .catch((err) => {
        if (isStaleDeployError(err) && reloadForNewDeploy()) return;
        setError("Gagal memuat data. Akses mungkin sudah habis — buka kunci lagi dari halaman form.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  return (
    <div className="dc">
      <style>{CSS}</style>

      <div className="dc-toolbar">
        <Link href="/results" className="dc-btn dc-btn-ghost">
          ← Kembali ke Results
        </Link>
        <button type="button" className="dc-btn" onClick={load} disabled={loading}>
          ↻ {loading ? "Memuat…" : "Refresh data"}
        </button>
      </div>

      {error && <p className="dc-error">{error}</p>}
      {!report && loading && <p className="dc-muted dc-center">Mengambil data dari Firebase…</p>}

      {report && (
        <>
          <Summary report={report} />

          <div className="dc-tabs" role="tablist">
            <TabBtn active={tab === "problems"} onClick={() => setTab("problems")} warn={report.problems.length > 0}>
              Respon bermasalah ({report.problems.length})
            </TabBtn>
            <TabBtn active={tab === "teachers"} onClick={() => setTab("teachers")}>
              Per guru
            </TabBtn>
            <TabBtn active={tab === "classes"} onClick={() => setTab("classes")}>
              Per kelas
            </TabBtn>
          </div>

          {tab === "problems" && <Problems report={report} />}
          {tab === "teachers" && <Teachers report={report} />}
          {tab === "classes" && <Classes report={report} />}

          <p className="dc-muted dc-center dc-foot">
            Dicek {fmtTime(report.generatedAt)} · Halaman ini hanya menampilkan siapa menilai siapa, bukan isi jawaban.
          </p>
        </>
      )}
    </div>
  );
}

function TabBtn(props: { active: boolean; onClick: () => void; warn?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={props.active}
      onClick={props.onClick}
      className={`dc-tab ${props.active ? "dc-tab-on" : ""} ${props.warn ? "dc-tab-warn" : ""}`}
    >
      {props.children}
    </button>
  );
}

// ---------------- summary ----------------

function Summary({ report }: { report: DataCheckReport }) {
  const t = report.totals;
  return (
    <div className="dc-tiles">
      <div className="dc-card dc-tile">
        <p className="dc-tile-label">Respon sesuai</p>
        <p className="dc-tile-value">
          {t.valid}
          <span className="dc-tile-of"> / {t.expected}</span>
        </p>
        <div className="dc-bar">
          <div style={{ width: `${pct(t.valid, t.expected)}%` }} />
        </div>
        <p className="dc-muted">{pct(t.valid, t.expected)}% dari respon yang diharapkan</p>
      </div>
      <div className={`dc-card dc-tile ${t.invalid ? "dc-tile-bad" : "dc-tile-good"}`}>
        <p className="dc-tile-label">Respon bermasalah</p>
        <p className="dc-tile-value">{t.invalid}</p>
        <p className="dc-muted">{t.invalid ? "tidak dihitung ke guru" : "semua murid sesuai gurunya ✓"}</p>
      </div>
      <div className="dc-card dc-tile">
        <p className="dc-tile-label">Total di Firebase</p>
        <p className="dc-tile-value">{t.responses}</p>
        <p className="dc-muted">semua dokumen feedback</p>
      </div>
      <div className="dc-card dc-tile">
        <p className="dc-tile-label">Guru lengkap</p>
        <p className="dc-tile-value">
          {t.teachersComplete}
          <span className="dc-tile-of"> / {t.teachers}</span>
        </p>
        <p className="dc-muted">semua murid sudah mengisi</p>
      </div>
    </div>
  );
}

// ---------------- problems ----------------

function Problems({ report }: { report: DataCheckReport }) {
  if (!report.problems.length) {
    return (
      <div className="dc-card dc-center dc-allgood">
        <p className="dc-big">✓ Semua respon sesuai</p>
        <p className="dc-muted">Setiap murid yang mengisi terdaftar di kelasnya dan menilai guru yang memang mengajar kelasnya.</p>
      </div>
    );
  }
  return (
    <div className="dc-card dc-pad0">
      <div className="dc-scroll">
        <table className="dc-table">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Murid</th>
              <th>Kelas</th>
              <th>Guru</th>
              <th>Masalah</th>
            </tr>
          </thead>
          <tbody>
            {report.problems.map((p) => (
              <tr key={p.id}>
                <td className="dc-nowrap">{fmtTime(p.createdAt)}</td>
                <td>{p.name}</td>
                <td>{p.class}</td>
                <td className="dc-nowrap">{p.teacherName}</td>
                <td>
                  {p.issues.map((i) => (
                    <p key={i.code} className="dc-issue">
                      {i.message}
                    </p>
                  ))}
                  <p className="dc-docid">ID: {p.id}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="dc-muted dc-padx">
        Respon di atas tidak ikut dihitung sebagai respon sah guru. Hapus atau perbaiki dokumennya di Firebase Console → Firestore → koleksi
        <b> feedback</b> (pakai ID di atas).
      </p>
    </div>
  );
}

// ---------------- per teacher ----------------

function Teachers({ report }: { report: DataCheckReport }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "open">("all");

  const list = useMemo(
    () =>
      report.teachers
        .filter((t) => t.teacherName.toLowerCase().includes(q.trim().toLowerCase()))
        .filter((t) => only === "all" || t.status !== "complete" || t.invalid > 0),
    [report.teachers, q, only]
  );

  return (
    <>
      <div className="dc-card dc-filters">
        <input className="dc-input" placeholder="Cari nama guru…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="dc-input dc-select" value={only} onChange={(e) => setOnly(e.target.value as "all" | "open")}>
          <option value="all">Semua guru</option>
          <option value="open">Yang belum lengkap / ada masalah</option>
        </select>
      </div>
      {list.length === 0 && <p className="dc-muted dc-center">Tidak ada guru yang cocok.</p>}
      <div className="dc-list">
        {list.map((t) => (
          <TeacherRow key={t.teacherName} t={t} />
        ))}
      </div>
    </>
  );
}

function TeacherRow({ t }: { t: TeacherCheck }) {
  const s = STATUS[t.status];
  return (
    <details className="dc-card dc-teacher">
      <summary>
        <span className="dc-tname">{t.teacherName}</span>
        <span className="dc-tbar">
          <span className="dc-bar">
            <span style={{ width: `${pct(t.received, t.expected)}%` }} />
          </span>
          <span className="dc-count">
            {t.received}/{t.expected}
          </span>
        </span>
        <span className={`dc-chip ${s.cls}`}>{s.label}</span>
        {t.invalid > 0 && <span className="dc-chip dc-chip-bad">{t.invalid} bermasalah</span>}
      </summary>

      <div className="dc-classes">
        {t.classes.map((c) => (
          <div key={c.class} className="dc-class">
            <div className="dc-class-head">
              <b>{c.label}</b>
              <span className={c.missingCount === 0 && c.over === 0 ? "dc-ok" : "dc-muted"}>
                {c.filled.length}/{c.expected} mengisi
              </span>
            </div>
            {c.over > 0 && (
              <p className="dc-warn">
                ⚠ Ada {c.over} respon lebih dari seharusnya — kemungkinan murid S2 dari jalur yang salah ikut mengisi.
              </p>
            )}
            {c.missingCount > 0 && (
              <div className="dc-missing">
                <span className="dc-muted">
                  Belum mengisi ({c.missingCount})
                  {c.missing.length !== c.missingCount ? " — daftar di bawah berisi semua murid S2 yang belum mengisi (belum dipisah Sci/Soc)" : ""}:
                </span>
                <div className="dc-names">
                  {c.missing.map((n) => (
                    <span key={n} className="dc-name">
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {c.note && <p className="dc-note">{c.note}</p>}
          </div>
        ))}
      </div>
    </details>
  );
}

// ---------------- per class matrix ----------------

function Classes({ report }: { report: DataCheckReport }) {
  const [cls, setCls] = useState(report.classes[0]?.class ?? "");
  const m = report.classes.find((c) => c.class === cls);

  const mark = (t: string) =>
    cls === "S2" && S2_SCI_ONLY_TEACHERS.includes(t) ? " (Sci)" : cls === "S2" && S2_SOC_ONLY_TEACHERS.includes(t) ? " (Soc)" : "";

  return (
    <div className="dc-card">
      <div className="dc-class-pick">
        {report.classes.map((c) => (
          <button key={c.class} type="button" className={`dc-pill ${c.class === cls ? "dc-pill-on" : ""}`} onClick={() => setCls(c.class)}>
            {c.class}
          </button>
        ))}
      </div>

      {m && (
        <>
          <div className="dc-scroll">
            <table className="dc-table dc-matrix">
              <thead>
                <tr>
                  <th className="dc-sticky">Murid</th>
                  {m.teachers.map((t) => (
                    <th key={t} title={t}>
                      {short(t)}
                      {mark(t)}
                    </th>
                  ))}
                  <th>Selesai</th>
                </tr>
              </thead>
              <tbody>
                {m.students.map((s) => (
                  <tr key={s.name}>
                    <td className="dc-sticky">{s.name}</td>
                    {m.teachers.map((t) => {
                      const done = s.done.includes(t);
                      return (
                        <td key={t} className={done ? "dc-yes" : "dc-no"} title={`${s.name} → ${t}: ${done ? "sudah" : "belum"}`}>
                          {done ? "✓" : "·"}
                        </td>
                      );
                    })}
                    <td className="dc-nowrap">
                      {s.done.length}/{m.teachers.length}
                    </td>
                  </tr>
                ))}
                <tr className="dc-total">
                  <td className="dc-sticky">Jumlah</td>
                  {m.teachers.map((t) => (
                    <td key={t}>{m.students.filter((s) => s.done.includes(t)).length}</td>
                  ))}
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          {cls === "S2" && (
            <p className="dc-note">
              S2 di website = S2 Sci + S2 Soc. Guru bertanda (Sci) hanya diisi 9 murid S2 Sci, guru bertanda (Soc) hanya diisi 1 murid S2 Soc
              {report.s2SocKnown ? "." : " — nama murid S2 Soc belum diatur di lib/s2-tracks.ts."}
            </p>
          )}
          <p className="dc-muted dc-padt">✓ = sudah mengisi (respon sah) · · = belum</p>
        </>
      )}
    </div>
  );
}

const CSS = `
  .dc { font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; }
  .dc-card { background: #fff; border-radius: 16px; padding: 1.5rem; margin-bottom: 1rem; box-shadow: 0 10px 30px rgba(10,114,181,0.08); }
  .dc-pad0 { padding: 0; overflow: hidden; }
  .dc-padx { padding: 0.9rem 1.25rem 1.1rem; }
  .dc-padt { margin-top: 0.75rem !important; }
  .dc-muted { color: #64748b; font-size: 0.85rem; margin: 0; }
  .dc-center { text-align: center; }
  .dc-foot { margin-top: 1.5rem; font-size: 0.78rem; }
  .dc-error { background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; padding: 1rem; border-radius: 8px; font-weight: 500; }
  .dc-nowrap { white-space: nowrap; }

  .dc-toolbar { display: flex; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 1rem; }
  .dc-btn {
    display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.6rem 1.1rem; border-radius: 8px; border: none;
    background: #0a72b5; color: #fff; font-weight: 600; font-size: 0.92rem; font-family: inherit; cursor: pointer; text-decoration: none;
  }
  .dc-btn:hover:not(:disabled) { background: #085a91; }
  .dc-btn:disabled { opacity: 0.6; cursor: wait; }
  .dc-btn-ghost { background: #fff; color: #475569; border: 1px solid #cbd5e1; }
  .dc-btn-ghost:hover { background: #f1f5f9 !important; }

  .dc-tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; margin-bottom: 1rem; }
  @media (max-width: 800px) { .dc-tiles { grid-template-columns: repeat(2, 1fr); } }
  .dc-tile { margin: 0; padding: 1.1rem 1.25rem; }
  .dc-tile-label { font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; margin: 0; }
  .dc-tile-value { font-size: 1.9rem; font-weight: 700; color: #0f172a; margin: 0.2rem 0 0.35rem; }
  .dc-tile-of { font-size: 1rem; font-weight: 600; color: #94a3b8; }
  .dc-tile-bad { border-top: 4px solid #d9232d; }
  .dc-tile-bad .dc-tile-value { color: #d9232d; }
  .dc-tile-good { border-top: 4px solid #16a34a; }

  .dc-bar { display: block; height: 8px; border-radius: 99px; background: #e2e8f0; overflow: hidden; margin-bottom: 0.35rem; }
  .dc-bar > * { display: block; height: 100%; background: #0a72b5; border-radius: 99px; }

  .dc-tabs { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1rem; }
  .dc-tab {
    padding: 0.55rem 1rem; border-radius: 999px; border: 1px solid #cbd5e1; background: #fff; color: #475569;
    font-weight: 600; font-size: 0.9rem; font-family: inherit; cursor: pointer;
  }
  .dc-tab-on { background: #0a72b5; border-color: #0a72b5; color: #fff; }
  .dc-tab-warn:not(.dc-tab-on) { border-color: #f19a9f; color: #b91c1c; }

  .dc-allgood .dc-big { font-size: 1.25rem; font-weight: 700; color: #16a34a; margin: 0 0 0.3rem; }

  .dc-scroll { overflow-x: auto; }
  .dc-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
  .dc-table th { text-align: left; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.03em; color: #64748b; background: #f8fafc; padding: 0.65rem 0.8rem; border-bottom: 1px solid #e2e8f0; }
  .dc-table td { padding: 0.6rem 0.8rem; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  .dc-issue { margin: 0 0 0.2rem; color: #b91c1c; font-weight: 500; }
  .dc-docid { margin: 0.25rem 0 0; font-size: 0.7rem; color: #94a3b8; font-family: ui-monospace, monospace; word-break: break-all; }

  .dc-filters { display: flex; gap: 0.75rem; flex-wrap: wrap; padding: 1rem 1.25rem; }
  .dc-input {
    flex: 1; min-width: 200px; padding: 0.65rem 0.9rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.95rem;
    background: #f8fafc; font-family: inherit; color: #1e293b; outline: none;
  }
  .dc-input:focus { border-color: #0a72b5; background: #fff; }
  .dc-select { flex: 0 1 auto; }

  .dc-list { display: grid; gap: 0.6rem; }
  .dc-teacher { margin: 0; padding: 0; }
  .dc-teacher summary {
    display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; padding: 0.9rem 1.25rem; cursor: pointer; list-style: none;
  }
  .dc-teacher summary::-webkit-details-marker { display: none; }
  .dc-teacher summary::before { content: "▸"; color: #94a3b8; font-size: 0.8rem; transition: transform 0.15s; }
  .dc-teacher[open] summary::before { transform: rotate(90deg); }
  .dc-tname { font-weight: 600; min-width: 9.5rem; }
  .dc-tbar { flex: 1; display: flex; align-items: center; gap: 0.6rem; min-width: 160px; }
  .dc-tbar .dc-bar { flex: 1; margin: 0; }
  .dc-count { font-size: 0.85rem; font-weight: 600; color: #334155; min-width: 4.5rem; text-align: right; }
  .dc-chip { font-size: 0.72rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; white-space: nowrap; }
  .dc-chip-ok { background: #dcfce7; color: #166534; }
  .dc-chip-warn { background: #fef3c7; color: #92400e; }
  .dc-chip-bad { background: #fee2e2; color: #991b1b; }
  .dc-chip-none { background: #e2e8f0; color: #475569; }

  .dc-classes { border-top: 1px solid #e2e8f0; padding: 0.5rem 1.25rem 1rem; display: grid; gap: 0.25rem; }
  .dc-class { padding: 0.6rem 0; border-bottom: 1px dashed #e2e8f0; }
  .dc-class:last-child { border-bottom: none; }
  .dc-class-head { display: flex; justify-content: space-between; gap: 1rem; font-size: 0.92rem; }
  .dc-ok { color: #16a34a; font-size: 0.85rem; font-weight: 600; }
  .dc-missing { margin-top: 0.4rem; }
  .dc-names { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.35rem; }
  .dc-name { font-size: 0.76rem; background: #fef3c7; color: #78350f; padding: 0.2rem 0.55rem; border-radius: 6px; }
  .dc-note { font-size: 0.78rem; color: #475569; background: #f1f5f9; border-left: 3px solid #7cc0e8; padding: 0.4rem 0.6rem; margin: 0.5rem 0 0; border-radius: 0 6px 6px 0; }
  .dc-warn { font-size: 0.82rem; color: #991b1b; margin: 0.35rem 0 0; font-weight: 500; }

  .dc-class-pick { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1rem; }
  .dc-pill { padding: 0.35rem 0.85rem; border-radius: 999px; border: 1px solid #cbd5e1; background: #fff; font-weight: 600; font-size: 0.85rem; font-family: inherit; cursor: pointer; color: #475569; }
  .dc-pill-on { background: #0a72b5; border-color: #0a72b5; color: #fff; }
  .dc-matrix th, .dc-matrix td { text-align: center; padding: 0.45rem 0.5rem; white-space: nowrap; }
  .dc-matrix th:first-child, .dc-matrix td:first-child { text-align: left; }
  .dc-sticky { position: sticky; left: 0; background: #fff; z-index: 1; font-size: 0.8rem; }
  .dc-matrix th.dc-sticky { background: #f8fafc; }
  .dc-yes { color: #16a34a; font-weight: 700; background: #f0fdf4; }
  .dc-no { color: #cbd5e1; }
  .dc-total td { font-weight: 700; background: #f8fafc; }
`;
