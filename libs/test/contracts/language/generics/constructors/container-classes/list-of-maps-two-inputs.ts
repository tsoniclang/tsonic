import { Map } from "common:collections";
class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
class Box<T> { items: Map<int32, T>[]; constructor() { this.items = [new Map<int32, T>()]; } }
export function run(a: owned<Box<View>>, b: owned<Box<View>>, first: boolean): Box<View> { if (first) return move(a); return move(b); }