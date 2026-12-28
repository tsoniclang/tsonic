function count<T>(xs: T[]): uint32 { return xs.len(); }
export function run(): uint32 { return count(([(1), ([2])[0]])); }