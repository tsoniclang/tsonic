function pair(a: mut<uint32>, b: mut<uint32>): void { a += 1; b += 10; }
export function run(): uint32 {
    let cells: uint32[2] = [1, 0];
    let other: uint32[3] = [4, 5, 6];
    pair(cells[0], other[cells[0]]);
    return 100 * cells[0] + other[1];
}