export function run(k: int32): int32 {
  const base: int32 = k;
  let all: (() => int32)[] = [];
  all.push(() => base);
  all.push(() => base + 1);
  return all[0]() + all[1]();
}