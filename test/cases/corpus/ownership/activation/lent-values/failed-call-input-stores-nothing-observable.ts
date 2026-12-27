class Tx {
  constructor() {}
  @finish end(this: owned<Tx>): void {}
}
function fail(): never { throw new Error("bad"); }
function step(ok: boolean, n: int32): int32 {
  if (ok) { return n; }
  return fail();
}
function put(x: mut<Tx | null>, n: int32): int32 {
  if (x === null) { x = new Tx(); return 1; }
  return 0;
}
export function run(ok: boolean, n: int32): int32 {
  let x: Tx | null = null;
  let stored: int32 = 0;
  try {
    stored = put(x, step(ok, n));
    if (x !== null) { move(x).end(); }
  } catch (e) {
    return e.message === "bad" && x === null ? -1 : -2;
  }
  return stored * 10 + n;
}