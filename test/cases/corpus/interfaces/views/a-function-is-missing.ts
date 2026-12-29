interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
class Bag implements Reading<int32> { width(): uint32 { return 0; } }
export function run(bag: Bag): void { bag.width(); }
