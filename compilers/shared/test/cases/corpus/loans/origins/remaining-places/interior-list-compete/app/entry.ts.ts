import { Mutex, View } from "./guard.ts";

class Row {
    n: int32;
    view: origins<View, v>;
    constructor(v: owned<View>) { this.n = 0; this.view = move(v); }
}
type Box = Row[];
export function run(): void {
    let n: int32 = 1;
    let owner = new Mutex<Box>([new Row(new View(n))]);
    let guard = owner.lock();
    let a: mut<Row> = guard.value[0];
    let b: mut<Box> = guard.value;
    a.n = 1;
}
