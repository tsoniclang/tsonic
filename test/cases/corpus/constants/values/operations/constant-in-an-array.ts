class Point implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } }
const point = new Point(8);
function test(): int32 {
    let row: Point[2] = [point, point];
    row[0].n = 9;
    return row[0].n * 10 + row[1].n;
}
const result = test();
export function run(): int32 { return result; }