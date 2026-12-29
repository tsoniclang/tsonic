import { Arc } from "common:arc";
class Box<T> { items: T[1] | null; constructor() { this.items = null; } }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items = [() => n.value]; return move(a); }