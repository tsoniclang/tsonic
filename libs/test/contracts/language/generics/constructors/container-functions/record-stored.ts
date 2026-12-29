import { Arc } from "common:arc";
class Box<T> { items: { all: T[] }; constructor() { this.items = { all: [] }; } }
function store(all: mut<Box<() => int32>[]>, a: owned<Box<() => int32>>): void { all.push(move(a)); }
export function run(all: mut<Box<() => int32>[]>): void { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.all.push(() => n.value); store(all, move(a)); }