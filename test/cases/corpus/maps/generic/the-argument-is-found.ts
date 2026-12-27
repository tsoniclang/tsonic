function dropOne<T extends Copyable>(m: mut<Map<string, T>>): void { m.remove("a"); }
export function run(m: mut<Map<string, int32 | null>>): void { dropOne(m); }