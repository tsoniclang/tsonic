const seed: int32 = 19;
class View implements Copyable {
    value: borrow<int32, x>;
    constructor(x: int32) { this.value = x; }
}
function keep(v: owned<View>): int32 {
    const cell = new Mutex<View>(move(v));
    using read = cell.lock();
    return read.value.value;
}
export function run(): int32 { return keep(new View(seed)); }