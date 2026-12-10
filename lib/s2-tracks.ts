// S2 is ONE class on the website (10 students), but in the Term 2 schedule it is split:
//   S2 Sci = 9 students, S2 Soc = 1 student.
// Most S2 teachers are rated by both tracks (10 responses). A few are rated by only one track.
// The data check uses this file to know how many S2 responses each teacher should get.

/** Rated by S2 Sci only → 9 responses expected from S2. */
export const S2_SCI_ONLY_TEACHERS: string[] = ["Febry Sensei", "Rifki Sensei"];

/** Rated by S2 Soc only → 1 response expected from S2. */
export const S2_SOC_ONLY_TEACHERS: string[] = ["Alda Sensei"];

/**
 * Names of the S2 Soc student(s), written exactly as in the student list.
 * Leave empty if unknown: the check then only compares COUNTS for the teachers above.
 * Fill it in (e.g. ["NAMA MURID"]) and the check can also say WHICH S2 student
 * filled a form they should not have, and who is still missing.
 */
export const S2_SOC_STUDENTS: string[] = [];

export const S2_SCI_SIZE = 9;
export const S2_SOC_SIZE = 1;
