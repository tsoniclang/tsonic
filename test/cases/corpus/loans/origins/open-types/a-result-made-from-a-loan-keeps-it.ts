class View implements Copyable { n: borrow<Shared<int32>>; constructor(n: Shared<int32>) { this.n = n; } }
function run<T extends Copyable>(first: owned<T>, load: (key: Shared<int32>) => T): void { let x = move(first); { const n = new Shared<int32>(1); x = load(n); } const y = move(x); }
export function use(o: Shared<int32>): void { run<View>(new View(o), key => new View(key)); }