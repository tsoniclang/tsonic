async function pau(): Task<int32> { return 1; }
class A { constructor() {} f(): int32 { return await pau(); } }
export function main(): void {}