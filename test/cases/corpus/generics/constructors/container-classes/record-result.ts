class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { items: { all: T[] }; constructor() { this.items = { all: [] }; } }
export function run(m: int32): Box<View> { const n: int32 = 1; let a = new Box<View>(); a.items.all.push(new View(n)); return move(a); }