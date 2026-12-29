function twice(n: int32): int32 { return n * 2; }

class Page<N extends comptime<uint32>> { count(): uint32 { return N; } }
function item(value: Page<2> | Page<3>): uint32 {
    const width = twice(1);
    switch (value) {
        case is<Page<width>>: return value.count();
        default: return value.count() + 10;
    }
}
export function read(tall: boolean): uint32 {
    if (tall) return item(new Page<3>());
    return item(new Page<2>());
}