import { Deque } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
class Box { items: Deque<Camera>; constructor() { this.items = new Deque<Camera>(); } }
export function run(): uint32 { const b = new Box(); return b.items.count(); }