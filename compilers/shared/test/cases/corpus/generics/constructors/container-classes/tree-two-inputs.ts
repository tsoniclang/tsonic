class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { own: T[]; items: Box<T>[]; constructor() { this.own = []; this.items = []; } }
export function run(a: owned<Box<View>>, b: owned<Box<View>>, first: boolean): Box<View> { if (first) return move(a); return move(b); }