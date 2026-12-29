function* numbers(): Sequence<int32> { yield 1; }
export function run(): void { for (const item of numbers()) item = 2; }