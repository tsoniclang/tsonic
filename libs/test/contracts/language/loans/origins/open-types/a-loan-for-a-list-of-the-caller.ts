import { Arc } from "common:arc";
class View implements Clone { n: borrow<Arc<int32>>; constructor(n: Arc<int32>) { this.n = n; } }
function put<T>(to: mut<T[]>, t: owned<T>): void { to.push(move(t)); }
export function use(to: mut<View[]>): void { const n = new Arc<int32>(1); put<View>(to, new View(n)); }