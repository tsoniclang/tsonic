import { Guard, Mutex, View } from "./guard.ts";

class Row {
    n: int32;
    view: origins<View, v>;
    constructor(v: owned<View>) { this.n = 0; this.view = move(v); }
}
type Box = { left: Row };
export function run(): void {
    let n: int32 = 1;
    let owner = new Mutex<Box>({ left: new Row(new View(n)) });
    let guard = owner.lock();
    let a: mut<Row> = guard.value.left;
    finish(move(guard));
    a.n = 1;
}

function finish(x: owned<Guard<Box>>): void {}
