import { Arc } from "common:arc";
function hold(f: owned<() => int32>): () => int32 { return move(f); }
function make(): () => int32 { return () => 1; }
export function run(o: mut<() => int32>): void { const n = new Arc<int32>(1); let a: () => int32 = () => 1; [o, a] = [hold(() => n.value), make()]; }