import { Arc } from "common:arc";
function hold(f: owned<() => int32>): () => int32 { return move(f); }
export function run(o: mut<() => int32>): void { const n = new Arc<int32>(1); [o] = [hold(() => n.value)]; }