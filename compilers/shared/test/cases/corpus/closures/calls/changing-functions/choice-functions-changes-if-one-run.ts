function choose(b: boolean): int32 {
  let n = 1;
  let k = b ? (): void => { n = 2; } : (): void => {};
  k();
  return n;
}
export function run(b: boolean): int32 {
  return choose(b);
}