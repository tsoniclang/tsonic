import { record, notes } from "./boundary";
class Tx {
    @finish close(this: owned<Tx>): void { record(1); }
}

class Other { @finish close(this: owned<Other>): void { record(2); } }
function finishOne(x: owned<Tx | Other>): void {
    if (is<Tx>(x)) { move(x).close(); return; }
    move(x).close();
}
export function run(first: boolean): int32[] {
    finishOne(first ? new Tx() : new Other());
    return notes();
}
