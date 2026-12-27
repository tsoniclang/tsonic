import { Deque } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
export function run(): uint32 { return new Deque<Camera>().count(); }