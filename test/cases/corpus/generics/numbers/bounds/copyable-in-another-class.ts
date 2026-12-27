class Keep<T extends Copyable> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
export function f<T extends int32 | float64>(x: T): Keep<T> { return new Keep<T>(x); }