function* numbers(): Sequence<int32> { yield 1; }
export function run(): void { const all = numbers(); for (const item of move(all)) {} for (const item of move(all)) {} }