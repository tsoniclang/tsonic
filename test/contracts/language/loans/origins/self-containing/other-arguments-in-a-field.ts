import { Arc } from "common:arc";
class Mixed<T> { value: T; next: Mixed<() => int32>[]; constructor(value: owned<T>) { this.value = move(value); this.next = []; } }
class W { one: Mixed<int32>; constructor() { this.one = new Mixed<int32>(1); } }
export function run(): W { const n = new Arc<int32>(1); let w = new W(); w.one.next.push(new Mixed<() => int32>(() => n.value)); return move(w); }