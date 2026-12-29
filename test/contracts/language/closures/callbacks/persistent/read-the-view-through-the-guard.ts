import { Mutex } from "common:mutex";
const seed: int32 = 19;
class View implements Clone {
    value: borrow<int32, x>;
    constructor(x: int32) { this.value = x; }
}
function keep(v: owned<View>): int32 {
    const cell = new Mutex<View>(move(v));
    let read = cell.lock();
    return read.value.value;
}
export function run(): int32 { return keep(new View(seed)); }