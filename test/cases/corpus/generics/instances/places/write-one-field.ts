type Row = { n: int32 | null, m: int32 | null };
function update<T extends ImplicitlyCopyable>(items: mut<Row[]>, i: uint32, value: T): int32 {
    if (items[0].m === null || !is<int32>(value)) return -1;
    items[i].n = 9;
    return (items[0].n ?? 0) * 10 + (items[0].m ?? 0);
}
export function run(i: uint32): int32 {
    let rows: Row[] = [{ n: null, m: 7 }, { n: 3, m: 2 }];
    return update<int32>(rows, i, 5);
}