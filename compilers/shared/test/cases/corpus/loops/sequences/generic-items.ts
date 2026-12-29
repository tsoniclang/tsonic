function* once<T extends Clone & Send>(value: owned<T>): Sequence<T> { yield move(value); }
function count<T extends Clone & Send>(items: owned<Sequence<T>>): uint32 { let n: uint32 = 0; for (const item of move(items)) n = n + 1; return n; }
export function run(): uint32 { return count(once("a")); }