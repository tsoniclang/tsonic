class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { own: T[]; items: Box<T>[]; constructor() { this.own = []; this.items = []; } }
export function run(all: mut<Box<View>[]>, a: owned<Box<View>>): void { all.push(move(a)); }