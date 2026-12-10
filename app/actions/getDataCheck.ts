"use server";

import { hasResultsAccess } from "@/lib/results-auth";
import { readResponseIdentities } from "@/lib/feedback-db";
import { buildDataCheck, type DataCheckReport } from "@/lib/data-check";
import { getMasterOptions } from "@/app/actions/getMasterOptions";

/**
 * Checks every response in Firestore against the student list and the
 * class → teacher list. Only callable after unlocking the results page.
 * Sends names / classes / teachers only — never the students' answers.
 */
export async function getDataCheck(): Promise<DataCheckReport> {
  if (!(await hasResultsAccess())) throw new Error("Unauthorized");
  const [master, responses] = await Promise.all([getMasterOptions(), readResponseIdentities()]);
  return buildDataCheck(master, responses);
}
