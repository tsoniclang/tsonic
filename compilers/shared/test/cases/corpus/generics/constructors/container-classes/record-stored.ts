class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { items: { all: T[] }; constructor() { this.items = { all: [] }; } }
export function run(all: mut<Box<View>[]>, a: owned<Box<View>>): void { all.push(move(a)); }