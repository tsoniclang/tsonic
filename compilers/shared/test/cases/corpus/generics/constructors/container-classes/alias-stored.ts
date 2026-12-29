class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
type Many<T> = T[];
class Box<T> { items: Many<T>; constructor() { this.items = []; } }
export function run(all: mut<Box<View>[]>, a: owned<Box<View>>): void { all.push(move(a)); }