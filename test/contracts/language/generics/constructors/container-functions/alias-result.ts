import { Arc } from "common:arc";
type Many<T> = T[];
class Box<T> { items: Many<T>; constructor() { this.items = []; } }
export function run(): Box<() => int32> { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.push(() => n.value); return move(a); }