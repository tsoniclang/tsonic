import { Arc } from "common:arc";
function hold(f: owned<() => int32>): () => int32 { return move(f); }
export function run(): () => int32 { const n = new Arc<int32>(1); const [a] = [hold(() => n.value)]; return move(a); }