interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
class Bag implements Reading<int32> { value: string; constructor() { this.value = ""; } width(): int32 { return 0; } by(position: uint32): borrow<string, this> { return this.value; } }
