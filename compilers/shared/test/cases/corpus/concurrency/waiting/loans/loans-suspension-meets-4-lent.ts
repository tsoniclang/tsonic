async function pau(): Task<int32> { return 1; }
function see(n: int32[]): int32 { return n[0]; }
async function f(q: boolean, x: int32[]): Task<int32> { while (ask()) { see(x); await pau(); } return 1; }
function ask(): boolean { return true; }
export function main(): void {}