import { Arc } from "common:arc";
class One<T> { one: T; constructor(one: owned<T>) { this.one = move(one); } }
class Box<T> { items: One<T>[]; constructor() { this.items = []; } }
function store(all: mut<Box<() => int32>[]>, a: owned<Box<() => int32>>): void { all.push(move(a)); }
export function run(all: mut<Box<() => int32>[]>): void { const n = new Arc<int32>(1); let a = new Box<() => int32>(); a.items.push(new One<() => int32>(() => n.value)); store(all, move(a)); }