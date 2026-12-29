function poll(rows: mut<Slice<int32>>): void { rows[0] += 1; }
function poll(row: int32): void { throw new Error("scalar"); }
function bump(n: mut<int32>): void { n += 1; }
function bump(n: string): void { throw new Error("text"); }
function edit(n: mut<int32>): mut<int32, n> { return n; }
class Pair { x: int32; constructor() { this.x = 0; } }
export function run(): int32 {
    let rows: int32[] = [1, 2];
    let i: uint32 = 1;
    poll(rows.slice(i));
    poll(rows.slice(0).slice(i));
    poll(rows);
    let pair = new Pair();
    bump(edit(pair.x));
    bump(pair.x);
    return rows[0] * 100 + rows[1] * 10 + pair.x;
}
export function main(): void {}
