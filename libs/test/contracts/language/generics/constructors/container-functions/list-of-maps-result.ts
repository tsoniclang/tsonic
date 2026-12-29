import { Arc } from "common:arc";
import { Map } from "common:collections";
class Box<T> { items: Map<int32, T>[]; constructor() { this.items = [new Map<int32, T>()]; } }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items[0].set(1, () => n.value); return move(a); }