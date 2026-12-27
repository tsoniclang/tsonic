function total<S extends Indexed<int32>>(items: S): uint32 { return items.count(); }
export function list(items: int32[]): uint32 { return total(items); }
export function array(items: int32[3]): uint32 { return total(items); }