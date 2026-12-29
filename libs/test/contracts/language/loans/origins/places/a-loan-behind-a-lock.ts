import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
class In { f: () => int32; constructor() { this.f = () => 1; } }
export function run(m: Arc<Mutex<In>>): void { const n = new Arc<int32>(1); let g = m.value.lock(); let e: mut<In> = g.value; e.f = () => n.value; }