type Bytes = Slice<uint8>;
export function total(data: Bytes): uint32 { let sum: uint32 = 0; for (const item of data) { sum += uint32(item); } return sum; }
export function middle(data: Slice<uint8>): borrow<Slice<uint8>, data> { return data.slice(1, 3); }
export function change(data: mut<Slice<uint8>>): mut<Slice<uint8>, data> { return data.slice(1); }
export function run(): uint32 {
    let items: uint8[4] = [1, 2, 3, 4];
    const view: borrow<Slice<uint8>> = items;
    const sum = total(view) + total(middle(items));
    let last: mut<Slice<uint8>> = change(items);
    last[0] = 9;
    return sum + total(last);
}