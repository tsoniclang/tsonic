function gate(item: int32): never { throw new Error("selected"); }
function gate(item: int32 | null): boolean { return false; }
function probe(value: mut<int32 | null>, flag: boolean): int32 {
    if (value === null) return 0;
    while (flag) { gate(value); break; }
    return 1;
}
export function run(flag: boolean): int32 {
    let value: int32 | null = 4;
    return probe(value, flag);
}