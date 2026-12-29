interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
export function run(items: Reading): void {}
