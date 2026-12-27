function count<T>(xs: ((x: T) => T)[], x: T): uint32 { return xs.count; }
export function run(): uint32 { return count([x => x], 1); }