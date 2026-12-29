interface Reader { read(): int32; }
class Good implements Reader { read(): int32 { return 40; } }
class Bad implements Reader { read(): int32 { return 1 / 0; } }
function read<T extends Reader>(item: T): int32 {
    try { return item.read(); } catch (e) { return 2; }
}
export function run(): int32 { return read<Good>(new Good()) + read<Bad>(new Bad()); }