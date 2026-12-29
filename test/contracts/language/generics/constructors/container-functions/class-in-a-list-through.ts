import { Arc } from "common:arc";
class One<T> { one: T; constructor(one: owned<T>) { this.one = move(one); } }
class Box<T> { items: One<T>[]; constructor() { this.items = []; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.push(new One<() => int32>(() => n.value)); return through<() => int32>(move(a)); }