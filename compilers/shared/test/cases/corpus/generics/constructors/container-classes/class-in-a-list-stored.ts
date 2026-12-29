class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class One<T> { one: T; constructor(one: owned<T>) { this.one = move(one); } }
class Box<T> { items: One<T>[]; constructor() { this.items = []; } }
export function run(all: mut<Box<View>[]>, a: owned<Box<View>>): void { all.push(move(a)); }