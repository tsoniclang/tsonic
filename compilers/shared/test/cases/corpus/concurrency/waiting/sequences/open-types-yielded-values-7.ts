async function pau(): Task<int32> { return 1; }
class A { constructor() { const n = await pau(); } }
export function main(): void {}