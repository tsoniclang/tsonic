import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
class Pair { a: Mutex<int32>; b: Mutex<int32>; constructor() { this.a = new Mutex<int32>(1); this.b = new Mutex<int32>(2); } }
export function f(m: Arc<Pair>): void {
    const q = m.clone();
    let first = m.value.a.lock();
    let second = q.value.b.lock();
}