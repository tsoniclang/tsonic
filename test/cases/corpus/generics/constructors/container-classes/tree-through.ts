class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { own: T[]; items: Box<T>[]; constructor() { this.own = []; this.items = []; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(m: int32): Box<View> { const n: int32 = 1; let a = new Box<View>(); let ab = new Box<View>(); ab.own.push(new View(n)); a.items.push(move(ab)); return through<View>(move(a)); }