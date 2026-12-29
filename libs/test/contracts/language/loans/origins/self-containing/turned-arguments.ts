import { Arc } from "common:arc";
class Turn<T, U, V> { value: T | null; next: Turn<U, V, T>[]; constructor() { this.value = null; this.next = []; } }
class W { all: Turn<int32, string, () => int32>[]; constructor() { this.all = []; } }
export function run(): W { const n = new Arc<int32>(1); let c = new Turn<() => int32, int32, string>(); c.value = () => n.value; let b = new Turn<string, () => int32, int32>(); b.next.push(move(c));
    let a = new Turn<int32, string, () => int32>(); a.next.push(move(b)); let w = new W(); w.all.push(move(a)); return move(w); }