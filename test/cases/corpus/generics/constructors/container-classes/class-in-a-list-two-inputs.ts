class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class One<T> { one: T; constructor(one: owned<T>) { this.one = move(one); } }
class Box<T> { items: One<T>[]; constructor() { this.items = []; } }
export function run(a: owned<Box<View>>, b: owned<Box<View>>, first: boolean): Box<View> { if (first) return move(a); return move(b); }