interface Row<T> { count(): uint32; at(position: uint32): borrow<T, this>; }
export function run(items: Row<int32>): void { for (const item of items) {} }