// Year-end promotion helpers.

// "Class 11 Bio · Morning" -> "Class 12 Bio · Morning": the first number in the name goes up by one.
export function nextName(name) {
  return String(name).replace(/\d+/, (n) => String(Number(n) + 1));
}

// The batch most likely meant as "next class" for `from`: same name with the number +1, else null.
export function suggestNext(from, batches) {
  const want = nextName(from.name).trim().toLowerCase();
  if (want === from.name.trim().toLowerCase()) return null;
  return batches.find((b) => b.id !== from.id && b.name.trim().toLowerCase() === want) || null;
}
