export function run(n: int32): int32 {
  let x = n;
  let k = (): void => { x = x + 1; };
  k();
  k();
  return x;
}