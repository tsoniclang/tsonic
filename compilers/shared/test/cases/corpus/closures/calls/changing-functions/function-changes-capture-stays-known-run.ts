function change(k: mut<() => void>): void { k(); }
export function run(): int32 {
  let n = 1;
  change((): void => { n = 2; });
  return n;
}