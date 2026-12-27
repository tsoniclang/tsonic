function none<T>(a: T | null): T[] { return []; }
export function run(): uint32 { return none(null).count; }