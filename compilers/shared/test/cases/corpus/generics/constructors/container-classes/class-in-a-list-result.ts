class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class One<T> { one: T; constructor(one: owned<T>) { this.one = move(one); } }
class Box<T> { items: One<T>[]; constructor() { this.items = []; } }
export function run(m: int32): Box<View> { const n: int32 = 1; let a = new Box<View>(); a.items.push(new One<View>(new View(n))); return move(a); }