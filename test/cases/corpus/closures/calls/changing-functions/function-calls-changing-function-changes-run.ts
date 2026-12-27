export function run(): int32 {
  let n = 1;
  let j = (): void => { n = 2; };
  let k = (): void => { j(); };
  k();
  return n;
}