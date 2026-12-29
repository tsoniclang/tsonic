import { Arc } from "common:arc";
class Box<T> { items: T[]; constructor() { this.items = []; } }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.push(() => n.value); return move(a); }