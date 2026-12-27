class Box<T = int32> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
export function f(): void { const b = new Box("x"); }