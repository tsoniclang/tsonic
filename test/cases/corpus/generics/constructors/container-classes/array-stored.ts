class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { items: T[1] | null; constructor() { this.items = null; } }
export function run(all: mut<Box<View>[]>, a: owned<Box<View>>): void { all.push(move(a)); }