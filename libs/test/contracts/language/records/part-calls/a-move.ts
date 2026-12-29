import { Arc } from "common:arc";
export function run(o: mut<() => int32>): void { const n = new Arc<int32>(1); let g = () => n.value; [o] = [move(g)]; }