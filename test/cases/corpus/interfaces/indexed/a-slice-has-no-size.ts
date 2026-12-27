function total<S extends Indexed<int32>>(items: S): uint32 { return items.count(); }
export function run(items: Slice<int32>): uint32 { return total(items); }