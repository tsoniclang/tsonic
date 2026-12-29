interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
class Bag implements Reading<int32>, Reading<int32> { value: int32; constructor() { this.value = 1; } width(): uint32 { return 1; } by(position: uint32): borrow<int32, this> { return this.value; } }
