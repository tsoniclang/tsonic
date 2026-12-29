class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
type Many<T> = T[];
class Box<T> { items: Many<T>; constructor() { this.items = []; } }
export function run(m: int32): Box<View> { const n: int32 = 1; let a = new Box<View>(); a.items.push(new View(n)); return move(a); }