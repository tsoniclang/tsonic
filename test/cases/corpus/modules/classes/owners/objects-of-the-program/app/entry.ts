import { Deque } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { let d = new Deque<Camera>(); d.push(new Camera(1)); const c = d.pop(); return c === null ? 0 : c.n; }