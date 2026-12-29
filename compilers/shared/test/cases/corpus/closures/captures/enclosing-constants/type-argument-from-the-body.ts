function each<T>(f: () => T): T { return f(); }
export function run(): uint8 { const n: uint32 = 2; return each(() => new uint8[n]())[1]; }