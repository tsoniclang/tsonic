import { Arc } from "common:arc";
class Mixed<T> { value: T; next: Mixed<() => int32>[]; constructor(value: owned<T>) { this.value = move(value); this.next = []; } }
function same(a: owned<Mixed<int32>>): Mixed<int32> { return move(a); }
export function run(): Mixed<int32> { const n = new Arc<int32>(1); let a = new Mixed<int32>(1); a.next.push(new Mixed<() => int32>(() => n.value)); return same(move(a)); }