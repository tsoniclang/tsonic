import { Map } from "common:collections";
class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { items: Map<int32, T>[]; constructor() { this.items = [new Map<int32, T>()]; } }
export function run(m: int32): Box<View> { const n: int32 = 1; let a = new Box<View>(); a.items[0].set(1, new View(n)); return move(a); }