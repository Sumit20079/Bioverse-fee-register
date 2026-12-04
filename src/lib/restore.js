// Reading a backup file and working out what it would add. Restoring only ever ADDS rows that
// are missing (matched by id). It never changes or deletes anything that is already there.

export function parseBackup(text) {
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('This is not a backup file (it could not be read).');
  }
  if (!j || j.app !== 'bioverse-fee-register' || !Array.isArray(j.batches) || !Array.isArray(j.students) || !Array.isArray(j.payments)) {
    throw new Error('This file is not a Fee Register backup. Use a file from “Download backup”.');
  }
  // Backups made before admissions were included have no `applications` list (null = "not in this file").
  return { batches: j.batches, students: j.students, payments: j.payments, applications: Array.isArray(j.applications) ? j.applications : null, exams: Array.isArray(j.exams) ? j.exams : null, exam_marks: Array.isArray(j.exam_marks) ? j.exam_marks : null, class_days: Array.isArray(j.class_days) ? j.class_days : null, exported_at: j.exported_at };
}

// `current` is everything in the database right now, including Recently deleted.
export function planRestore(file, current) {
  const have = (rows) => new Set(rows.map((r) => r.id));
  const hb = have(current.batches);
  const hs = have(current.students);
  const hp = have(current.payments);

  const batches = file.batches.filter((b) => b.id && !hb.has(b.id));
  const allBatches = new Set([...hb, ...batches.map((b) => b.id)]);

  // A student needs its batch, a payment needs its student, or the database would refuse it.
  let skipped = 0;
  const students = [];
  for (const s of file.students) {
    if (!s.id || hs.has(s.id)) continue;
    if (allBatches.has(s.batch_id)) students.push(s);
    else skipped++;
  }
  const allStudents = new Set([...hs, ...students.map((s) => s.id)]);
  const payments = [];
  for (const p of file.payments) {
    if (!p.id || hp.has(p.id)) continue;
    if (allStudents.has(p.student_id)) payments.push(p);
    else skipped++;
  }
  // Admission applications. `current.applications` is missing when they could not be loaded (offline), so then
  // nothing is planned for them. An enrolled application whose student is gone keeps its status but loses the link.
  const haveApps = current.applications ? have(current.applications) : null;
  const applications = [];
  if (haveApps && file.applications) {
    for (const a of file.applications) {
      if (!a.id || haveApps.has(a.id)) continue;
      applications.push(a.student_id && !allStudents.has(a.student_id) ? { ...a, student_id: null } : a);
    }
  }
  // Tests and their marks (older backups have none: null = "not in this file"). A test needs its batch, a mark needs its test and student.
  const haveExams = current.exams ? have(current.exams) : null;
  const haveMarks = current.exam_marks ? have(current.exam_marks) : null;
  const exams = [];
  const marks = [];
  if (haveExams && file.exams) {
    for (const e of file.exams) {
      if (!e.id || haveExams.has(e.id)) continue;
      if (allBatches.has(e.batch_id)) exams.push(e);
      else skipped++;
    }
    const allExams = new Set([...haveExams, ...exams.map((e) => e.id)]);
    for (const m of file.exam_marks || []) {
      if (!m.id || (haveMarks && haveMarks.has(m.id))) continue;
      if (allExams.has(m.exam_id) && allStudents.has(m.student_id)) marks.push(m);
      else skipped++;
    }
  }
  // Attendance: only days whose batch exists and that are not already recorded (same id, or same batch and date).
  const classDays = [];
  if (current.class_days && file.class_days) {
    const ids = have(current.class_days);
    const slots = new Set(current.class_days.map((d) => `${d.batch_id}|${d.held_on}`));
    for (const d of file.class_days) {
      if (!d.id || ids.has(d.id) || slots.has(`${d.batch_id}|${d.held_on}`)) continue;
      if (allBatches.has(d.batch_id)) classDays.push(d);
      else skipped++;
    }
  }
  return {
    batches,
    students,
    payments,
    applications,
    exams,
    marks,
    classDays,
    testsInFile: file.exams ? file.exams.length : null,
    skipped,
    appsInFile: file.applications ? file.applications.length : null,
    appsUnchecked: !!file.applications && !haveApps,
    inFile: { batches: file.batches.length, students: file.students.length, payments: file.payments.length },
    total: batches.length + students.length + payments.length + applications.length + exams.length + marks.length + classDays.length,
  };
}
