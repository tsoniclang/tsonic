class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { items: T[1] | null; constructor() { this.items = null; } }
export function run(m: int32): Box<View> { const n: int32 = 1; let a = new Box<View>(); a.items = [new View(n)]; return move(a); }