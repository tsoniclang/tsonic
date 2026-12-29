import { Arc } from "common:arc";
class Box<T> { items: { all: T[] }; constructor() { this.items = { all: [] }; } }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.all.push(() => n.value); return move(a); }