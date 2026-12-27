function f(n: mut<int32>): void { const k: (a: mut<int32>) => void = (a) => { a = 2; }; k(n); }
export function main(): void {}