import { Arc } from "common:arc";
export function run(m: Arc<int32>): int32 { const h = m.clone(); h.value = 1; return h.value; }