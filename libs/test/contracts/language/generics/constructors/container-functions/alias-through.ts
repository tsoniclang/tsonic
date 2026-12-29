import { Arc } from "common:arc";
type Many<T> = T[];
class Box<T> { items: Many<T>; constructor() { this.items = []; } }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.push(() => n.value); return through<() => int32>(move(a)); }