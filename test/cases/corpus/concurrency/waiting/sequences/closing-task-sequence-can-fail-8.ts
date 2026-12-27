async function pau(): Task<int32> { return 1; }
class T { @drop end(this: mut<T>): void { const t = pau(); } }
export function main(): void {}