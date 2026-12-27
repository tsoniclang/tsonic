function all<T>(a: Slice<T>): T[] { return [...a]; }
export function run(): uint32 { return all([1]).count; }