class W { out: string; xs: int32[]; constructor() { this.out = ""; this.xs = []; } 
  put(this: mut<this>, p: string): void { this.xs.push(5); this.xs = [...this.xs, 6]; } }
function g(xs: mut<int32[]>): void { xs.push(3); xs = [...xs, 7]; }
function h(rows: mut<int32[][]>, i: uint32): void { rows[i].push(3); rows[i] = [...rows[i], 7]; }
function o(xs: mut<int32[] | null>): void { if (xs !== null) { xs = [...xs, 7]; } }
function u(xs: mut<string[]>, a: string): void { xs = [...xs, a, a + "!"]; }
function item(fail: boolean): int32 { if (fail) { throw new Error("no"); } return 4; }
function many(c: boolean, fail: boolean): int32[] {
    let xs: int32[] = [1]; let ys: int32[] = [8, 9];
    try {
        xs = [...xs, item(false), item(false)];
        xs = [...xs, ...ys];
        xs = [...xs, 2, ...ys, item(false)];
        xs = c ? [...xs, item(false), int32(xs.len())] : [];
        xs = c ? (fail ? [5] : [...xs, ...ys]) : [3];
        xs = [...xs, item(fail)];
        xs = [...xs, 100];
    } catch (e) {}
    return move(xs);
}
function sum(xs: int32[]): int32 { let n: int32 = 0; for (const x of xs) { n = n * 3 + x; } return n % 100003; }
export function run(): int32 {
    let s: int32[] = [1]; s.push(2); g(s); let w = new W(); w.put(""); let r: int32[][] = [[1]]; h(r, 0);
    let q: string[] = []; u(q, "a"); let z: int32[] | null = [1]; o(z);
    let uu: int32[] | string = [1]; let pp: P | R = { xs: [2], k: 5 }; let ww: int32[] | null = [4]; v(uu, pp, ww, true);
    return (is<int32[]>(uu) ? sum(uu) : 0) + (is<P>(pp) ? sum(pp.xs) : 0) + (ww !== null ? sum(ww) : 0) + sum(s) + sum(w.xs) + sum(r[0]) + int32(q.len()) + sum(many(true, false)) + sum(many(true, true)) + sum(many(false, false));
}
type P = { xs: int32[], k: int32 };
type R = { r: string };
function v(u: mut<int32[] | string>, p: mut<P | R>, w: mut<int32[] | null>, c: boolean): void {
    if (is<int32[]>(u)) { u = [...u, 1]; }
    if (is<P>(p)) { p.xs = [...p.xs, p.k]; }
    if (w !== null) { w = c ? [...w, 3] : null; }
}
