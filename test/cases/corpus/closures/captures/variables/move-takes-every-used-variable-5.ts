function f(a: mut<int32>): void { let k = move((): void => { a = 2; }); }
export function main(): void {}