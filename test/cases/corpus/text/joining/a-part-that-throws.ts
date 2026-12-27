export function run(n: int32): string { return "a" + broken(n); }
function broken(n: int32): string { if (n === 0) throw new Error("none"); return "b"; }