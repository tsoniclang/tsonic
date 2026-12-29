import { Map } from "common:collections";
class Count { count: int32; constructor() { this.count = 4; } take(this: mut<this>): int32 { return replace(this.count, 0); } }
class Box { n: int32; constructor(n: int32) { this.n = n; } }
function next(x: mut<uint32>): uint32 { x += 1; return x; }
function value(): int32 { return 7; }
function local(n: int32): int32 { let x = n; const old = replace(x, 2); return old + x; }
function outside(x: mut<int32>): int32 { return replace(x, 0); }
function lent(x: mut<Box>, n: int32): int32 { return replace(x, new Box(n)).n; }
function element(xs: mut<int32[]>, i: uint32): int32 { return replace(xs[i], 3); }
function unused(xs: mut<int32[]>, i: uint32): void { replace(xs[i], 3); }
function unusedField(x: mut<Box>, n: int32): void { replace(x.n, n + 1); }
function expression(n: int32): int32 { let x = n; return x * 100 + replace(x, 2) * 10 + x; }
function computed(xs: mut<int32[]>, i: mut<uint32>): int32 { return replace(xs[next(i)], value()); }
function entry(m: mut<Map<string, int32>>): int32 { return replace(m["a"], 3); }
function exchange(xs: mut<int32[]>, i: uint32, j: uint32): void { xs.swap(i, j); }
function exchangeArray(xs: mut<int32[3]>, i: uint32): void { xs.swap(i, 0); }
function exchangeSlice(xs: mut<Slice<int32>>, i: uint32): void { xs.swap(i, 0); }
export function run(n: int32): string {
    let count = new Count(); let x = n; let box = new Box(n); let xs: int32[] = [1, 2, 3, 4]; let i: uint32 = 0; let m = new Map<string, int32>(); m.set("a", n); let ys: int32[3] = [5, 6, 7];
    let all = `${count.take()} ${count.count} ${local(n)} ${outside(x)} ${x} ${lent(box, 8)} ${box.n} ${element(xs, 0)} `;
    unused(xs, 1); unusedField(box, 4); exchange(xs, 0, 3); exchangeArray(ys, 2); exchangeSlice(ys.slice(1), 1);
    all += `${expression(n)} ${computed(xs, i)} ${i} ${entry(m)} ${m["a"]} ${xs[0]}${xs[1]}${xs[2]}${xs[3]} ${ys[0]}${ys[1]}${ys[2]} ${box.n}`;
    return all;
}