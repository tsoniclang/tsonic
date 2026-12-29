interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
export function run(items: int32[]): void { const seen: borrow<Reading<string>> = items; }
export function bound<S extends Reading<string>>(items: S): void {}
export function pass(items: int32[]): void { bound(items); }
