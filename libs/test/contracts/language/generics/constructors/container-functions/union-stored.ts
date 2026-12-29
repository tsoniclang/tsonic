import { Arc } from "common:arc";
class Box<T> { items: T | string; constructor() { this.items = ""; } }
function store(all: mut<Box<() => int32>[]>, a: owned<Box<() => int32>>): void { all.push(move(a)); }
export function run(all: mut<Box<() => int32>[]>): void { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items = () => n.value; store(all, move(a)); }