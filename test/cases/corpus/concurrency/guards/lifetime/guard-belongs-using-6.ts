class M { a: Mutex<int32>; b: Mutex<int32>; constructor() { this.a = new Mutex<int32>(1); this.b = new Mutex<int32>(1); } }
function f(m: M): void { using a = m.a.lock(); using b = m.b.lock(); using c = m.a.lock(); }
export function main(): void {}