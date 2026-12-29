import { Map } from "common:collections";
class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { items: Map<int32, T>[]; constructor() { this.items = [new Map<int32, T>()]; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(m: int32): Box<View> { const n: int32 = 1; let a = new Box<View>(); a.items[0].set(1, new View(n)); return through<View>(move(a)); }