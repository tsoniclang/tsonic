function source(a: int32[]): borrow<Slice<int32>, a> { return a.slice(1); }
function extend(xs: mut<int32[]>, ys: int32[][], flag: boolean): void {
    xs = [...xs, ...ys[0]];
    xs = [...xs, ...source(ys[1])];
    xs = [...xs, ...[1, 2]];
    xs = [...xs, flag ? 1 : 2];
}
export function run(flag: boolean): int32[] {
    let xs: int32[] = [9]; let ys: int32[][] = [[3, 4], [5, 6]];
    extend(xs, ys, flag); ys[0][0] = 8; ys[1][1] = 7; return move(xs);
}