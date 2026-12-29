import { Arc } from "common:arc";
class Box<T> { own: T[]; items: Box<T>[]; constructor() { this.own = []; this.items = []; } }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); let ab = new Box<() => int32>(); ab.own.push(() => n.value); a.items.push(move(ab)); return move(a); }