function g(k: () => int32, a: mut<int32>): void { }
function f(): void { let n = 1; g(() => n, n); }
export function main(): void {}