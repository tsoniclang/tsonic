interface Length { size(): uint32; }
class View implements Length {
    data: borrow<Slice<int32>, data>;
    constructor(data: Slice<int32>) { this.data = data; }
    size(): uint32 { return this.data.len(); }
}
function total<S extends Length>(items: S): uint32 { return items.size(); }
export function list(items: int32[]): uint32 { return total(new View(items)); }
export function array(items: int32[3]): uint32 { return total(new View(items)); }
