@reference
class Keep {
  k: () => int32;
  constructor(k: owned<() => int32>) { this.k = move(k); }
}
function make(n: int32): int32 {
  let x = n;
  const q = new Keep(move((): int32 => x));
  return q.k();
}
export function run(n: int32): int32 { return make(n); }