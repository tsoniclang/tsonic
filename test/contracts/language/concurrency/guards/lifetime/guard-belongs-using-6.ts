import { Mutex } from "common:mutex";
class M { a: Mutex<int32>; b: Mutex<int32>; constructor() { this.a = new Mutex<int32>(1); this.b = new Mutex<int32>(1); } }
function f(m: M): void { let a = m.a.lock(); let b = m.b.lock(); let c = m.a.lock(); }
export function main(): void {}