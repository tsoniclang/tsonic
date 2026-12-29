import { Deque } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
export function run(): uint32 { let d = new Deque<Deque<Camera>>(); d.push(new Deque<Camera>()); return d.count(); }