class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: C): C { return new C(a.n + b.n); } }
function end(log: mut<int32[]>): never { log.add(1); throw new Error("end"); }
function later(log: mut<int32[]>): int32 { log.add(2); return 0; }
export function run(): int32 {
    let log: int32[] = [];
    let items = [new C(7)];
    try { items[end(log)] += new C(later(log)); }
    catch (e) {
        if (e.message === "end" && log.count === 1 && items[0].n === 7) return log[0];
    }
    return 0;
}