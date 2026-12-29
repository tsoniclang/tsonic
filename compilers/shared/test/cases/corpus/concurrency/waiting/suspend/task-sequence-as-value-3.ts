async function pau(): Task<int32> { return 1; }
function f(): void { const t = pau(); const u = t; }
export function main(): void {}