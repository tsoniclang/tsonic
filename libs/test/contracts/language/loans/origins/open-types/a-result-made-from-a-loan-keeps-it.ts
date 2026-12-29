import { Arc } from "common:arc";
class View implements Clone { n: borrow<Arc<int32>>; constructor(n: Arc<int32>) { this.n = n; } }
function run<T extends Clone>(first: owned<T>, load: (key: Arc<int32>) => T): void { let x = move(first); { const n = new Arc<int32>(1); x = load(n); } const y = move(x); }
export function use(o: Arc<int32>): void { run<View>(new View(o), key => new View(key)); }