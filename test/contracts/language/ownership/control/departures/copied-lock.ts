import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
export function f(m: Arc<Mutex<int32>>): void { const q = m.clone(); let a = m.value.lock(); let b = q.value.lock(); }