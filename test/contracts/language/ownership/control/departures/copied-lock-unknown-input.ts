import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
export function f(m: Arc<Mutex<int32>>, n: Arc<Mutex<int32>>, flag: boolean): void {
    const q = flag ? m.clone() : n.clone();
    let a = m.value.lock();
    let b = q.value.lock();
}