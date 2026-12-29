import { Arc } from "common:arc";
class Box<T> { own: T[]; items: Box<T>[]; constructor() { this.own = []; this.items = []; } }
function store(all: mut<Box<() => int32>[]>, a: owned<Box<() => int32>>): void { all.push(move(a)); }
export function run(all: mut<Box<() => int32>[]>): void { const n = new Arc<int32>(1); let a = new Box<() => int32>(); let ab = new Box<() => int32>(); ab.own.push(() => n.value); a.items.push(move(ab)); store(all, move(a)); }