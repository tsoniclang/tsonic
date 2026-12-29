import { Arc } from "common:arc";
class Box<T> { own: T[]; items: Box<T>[]; constructor() { this.own = []; this.items = []; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); let ab = new Box<() => int32>(); ab.own.push(() => n.value); a.items.push(move(ab)); return through<() => int32>(move(a)); }