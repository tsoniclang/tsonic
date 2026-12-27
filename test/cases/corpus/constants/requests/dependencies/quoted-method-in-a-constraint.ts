function accept<T extends Sendable>(value: T): void {}
class Reader { constructor() {} count(f: ast<(n: int32) => int32>): uint32 { return comptime(f.inputs.count); } }
export function run(): uint32 { const item = new Reader(); accept(item); return item.count(n => n + 1); }