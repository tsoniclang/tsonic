import { Arc } from "common:arc";
type Many<T> = T[];
class Box<T> { items: Many<T>; constructor() { this.items = []; } }
function store(all: mut<Box<() => int32>[]>, a: owned<Box<() => int32>>): void { all.push(move(a)); }
export function run(all: mut<Box<() => int32>[]>): void { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.push(() => n.value); store(all, move(a)); }