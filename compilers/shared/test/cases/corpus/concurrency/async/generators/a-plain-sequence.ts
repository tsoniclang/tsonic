function* plain(): Sequence<int32> { yield 1; }
export async function run(): Task<void> { for await (const n of plain()) {} }