import { Deque } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
function send<T extends Sendable>(x: T): void { }
export function run(): void { const d = new Deque<Camera>(); send(d); }