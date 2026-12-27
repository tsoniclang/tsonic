function part(hit: mut<int32>): string { hit += 1; return "x"; }
export function run(i: uint32): string {
    let a: string[] = ["a"]; let hit: int32 = 0;
    try { a[i] += part(hit); } catch { return `${hit}:${a[0]}`; }
    return `${hit}:${a[0]}`;
}