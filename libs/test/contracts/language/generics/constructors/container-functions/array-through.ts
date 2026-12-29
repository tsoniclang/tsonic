import { Arc } from "common:arc";
class Box<T> { items: T[1] | null; constructor() { this.items = null; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items = [() => n.value]; return through<() => int32>(move(a)); }