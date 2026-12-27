function compute(): int32 {
    let row: int32[] = [1, 2];
    row.insert(1, 4);
    row.exchange(0, 2);
    const old = row.remove(1);
    return row[0] * 100 + old * 10 + row[1];
}
const result = compute();
export function run(): int32 { return result; }