function call<T extends Copyable>(f: owned<() => T>): T { return f(); }
function run<T extends Copyable>(first: owned<T>, g: (n: Shared<int32>) => T): void { let x = move(first); { const n = new Shared<int32>(1); x = call<T>(() => g(n)); } const y = move(x); }
export function use(): void { run<int32>(1, n => n.value); }