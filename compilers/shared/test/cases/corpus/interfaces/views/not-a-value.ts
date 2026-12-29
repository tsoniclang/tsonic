interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
export function run(): void { const made = new Reading<int32>(); }
export function name(): void { Reading(); }
