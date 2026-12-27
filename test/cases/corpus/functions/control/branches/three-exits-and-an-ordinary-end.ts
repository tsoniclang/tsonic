function stop(): never { throw new Error("stop"); }
function choose(left: boolean, right: boolean, fail: boolean, n: mut<int32>): void {
    if (left) return;
    if (right) throw new Error("right");
    if (fail) { if (stop()) n = 2; else n = 3; }
    n = 1;
}
export function run(left: boolean, right: boolean, fail: boolean): int32 {
    let n: int32 = 0;
    choose(left, right, fail, n);
    return n;
}