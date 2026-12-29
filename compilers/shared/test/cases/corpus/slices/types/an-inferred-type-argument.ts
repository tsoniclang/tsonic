function first<T>(value: T): borrow<T, value> { return value; }
export function run(data: Slice<int32>): void { first(data); }