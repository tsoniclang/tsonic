import { Arc } from "common:arc";
class Box<T> { items: { all: T[] }; constructor() { this.items = { all: [] }; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.all.push(() => n.value); return through<() => int32>(move(a)); }