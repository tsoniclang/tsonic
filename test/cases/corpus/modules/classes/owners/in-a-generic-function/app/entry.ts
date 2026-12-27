import { Deque } from "lib";
function fill<T>(d: mut<Deque<T>>, x: owned<T>): void { d.push(move(x)); }
export function run(): uint32 { let d = new Deque<string>(); fill(d, "a"); return d.count(); }