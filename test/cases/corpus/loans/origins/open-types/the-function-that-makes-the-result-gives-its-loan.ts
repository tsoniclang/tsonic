class View implements Copyable { n: borrow<Shared<int32>>; constructor(n: Shared<int32>) { this.n = n; } }
function call<T extends Copyable>(f: owned<() => T>): T { return f(); }
function run<T extends Copyable>(first: owned<T>, g: (n: Shared<int32>) => T): void { let x = move(first); { const n = new Shared<int32>(1); x = call<T>(() => g(n)); } const y = move(x); }
export function use(o: Shared<int32>): void { run<View>(new View(o), n => new View(n)); }