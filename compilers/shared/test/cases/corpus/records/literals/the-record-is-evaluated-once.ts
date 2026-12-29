type Holder = { callback: () => int32 };
class Count { n: int32; constructor() { this.n = 0; } next(this: mut<Count>): Holder { this.n += 1; const n = this.n; return { callback: move((): int32 => n) }; } }
export function run(): int32 { let c = new Count(); const a = c.next().callback(); return a * 10 + c.n; }