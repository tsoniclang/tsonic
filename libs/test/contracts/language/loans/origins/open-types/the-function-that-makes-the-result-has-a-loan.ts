import { Arc } from "common:arc";
function call<T extends Clone>(f: owned<() => T>): T { return f(); }
function run<T extends Clone>(first: owned<T>, g: (n: Arc<int32>) => T): void { let x = move(first); { const n = new Arc<int32>(1); x = call<T>(() => g(n)); } const y = move(x); }
export function use(): void { run<int32>(1, n => n.value); }