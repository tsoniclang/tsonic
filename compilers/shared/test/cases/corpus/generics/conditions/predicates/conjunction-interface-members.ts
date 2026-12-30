interface Tag {
    tag(): int32;
}
interface Count {
    count(): int32;
}
class Item implements Tag, Count {
    tag(): int32 {
        return 2;
    }
    count(): int32 {
        return 3;
    }
}
function read<T extends Tag & Count>(item: T): int32 {
    return item.tag() + item.count();
}
export function run(): int32 {
    return read(new Item());
}
