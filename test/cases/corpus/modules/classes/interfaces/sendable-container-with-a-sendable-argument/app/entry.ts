import { Deque } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
function send<T extends Sendable>(x: T): void {}
export function run(): int32 {
    let d = new Deque<Camera>();
    d.push(new Camera(27));
    send(d);
    const c = d.pop();
    return c === null ? 0 : c.n;
}