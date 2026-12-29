import { Mutex } from "common:mutex";
// 🌕
@reference class Camera {}
class Box<T> {}
class Counter {
    n: int32;
    constructor() { this.n = -2_147_483_648; }
    inc(this: mut<Counter>): void { this.n += 1; }
}
function usingLock(box: Mutex<int32>, nested: Box<Box<Camera>>): boolean {
    let guard = box.lock();
    const v\u0061lue = guard.value >> 1;
    return value < 10;
}
export function main(): void {}