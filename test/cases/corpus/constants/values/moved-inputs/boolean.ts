function p(n: uint32): uint32 { return n; }
function flag(b: owned<boolean>): void {}
export function run(): uint32 { const b: boolean = true; flag(move(b)); return comptime(b ? p(1) : p(2)); }