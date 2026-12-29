import { Arc } from "common:arc";
function run<T extends Clone>(first: owned<T>, load: (key: Arc<int32>) => T): void { let x = move(first); { const n = new Arc<int32>(1); x = load(n); } const y = move(x); }
export function use(): void { run<int32>(1, key => key.value); }