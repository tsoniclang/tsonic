function invoke(k: () => void): void { k(); }
export function run(): int32 {
  let n = 1;
  let k = (): void => { n = 2; };
  k = (): void => {};
  invoke(k);
  return n;
}