import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
export function run(m: Arc<Mutex<int32>>): void {let a=m.value.lock();let b=m.value.lock();}