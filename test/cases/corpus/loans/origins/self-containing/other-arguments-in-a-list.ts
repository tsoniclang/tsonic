class Mixed<T> { value: T; next: Mixed<() => int32>[]; constructor(value: owned<T>) { this.value = move(value); this.next = []; } }
class W { all: Mixed<int32>[]; constructor() { this.all = []; } }
export function run(): W { const n = new Shared<int32>(1); let a = new Mixed<int32>(1); a.next.add(new Mixed<() => int32>(() => n.value)); let w = new W(); w.all.add(move(a)); return move(w); }