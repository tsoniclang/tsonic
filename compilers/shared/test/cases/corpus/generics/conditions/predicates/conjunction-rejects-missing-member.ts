interface Tag {
    tag(): int32;
}
interface Count {
    count(): int32;
}
class Item implements Tag {
    tag(): int32 {
        return 1;
    }
}
function read<T extends Tag & Count>(item: T): int32 {
    return item.count();
}
export function run(): int32 {
    return read<Item>(new Item());
}
