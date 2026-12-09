"use server";

import { getMasterData } from "@/lib/master-data";
import { normalizeMaster, type MasterData } from "@/lib/master-types";
import fallback from "@/data/master-data.json";
import { isAllowedClass } from "@/lib/class-teachers";

/**
 * Class / student / teacher lists for the dropdowns.
 * Reads Firestore (settings/master). If that document is still empty
 * (seed not run yet) or Firestore fails, falls back to data/master-data.json
 * so the form keeps working.
 */
export async function getMasterOptions(): Promise<MasterData> {
  return onlyAllowedClasses(await loadMaster());
}

/**
 * Keep only classes that take part in the feedback (see lib/class-teachers.ts).
 * P1–P3 are dropped here too, so they disappear even if Firestore still lists them.
 * The teacher list stays complete (the results page needs every teacher).
 */
function onlyAllowedClasses(master: MasterData): MasterData {
  return {
    ...master,
    classes: master.classes.filter(isAllowedClass),
    students: master.students.filter((s) => isAllowedClass(s.class)),
  };
}

async function loadMaster(): Promise<MasterData> {
  try {
    const master = await getMasterData();
    if (master.students.length && master.teachers.length) return master;
    console.warn("[getMasterOptions] settings/master is empty — using data/master-data.json. Run `npm run seed`.");
  } catch (err) {
    console.error("[getMasterOptions] Firestore error — using data/master-data.json:", err);
  }
  return normalizeMaster(fallback);
}