export function run<T>(row: owned<T | null>): void { if (row === null) return; }
function request(v: owned<int32 | null>): void { run<int32>(move(v)); }
