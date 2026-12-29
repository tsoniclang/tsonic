export function run(): int32 {
  try {
    try { throw new Error("x"); }
    catch (e) { e = new Error("y"); throw move(e); }
  } catch (e) {
    return 2;
  }
  return 0;
}