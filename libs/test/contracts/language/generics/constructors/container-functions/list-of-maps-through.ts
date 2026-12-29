import { Arc } from "common:arc";
import { Map } from "common:collections";
class Box<T> { items: Map<int32, T>[]; constructor() { this.items = [new Map<int32, T>()]; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items[0].set(1, () => n.value); return through<() => int32>(move(a)); }