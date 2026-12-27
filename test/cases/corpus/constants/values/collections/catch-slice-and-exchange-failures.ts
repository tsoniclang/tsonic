function compute(): string {
    let row: int32[] = [1, 2];
    let seen = "";
    try { row.slice(2, 1); } catch (e) { seen += e.message; }
    try { row.exchange(0, 2); } catch (e) { seen += "|" + e.message; }
    return `${seen}|${row[0]},${row[1]}`;
}
const result = compute();
export function run(): string { return result; }