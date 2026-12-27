function two<U, V>(a: () => U, b: () => V): void { }
export function run(): int32 { two(() => one, () => other); return 1; }