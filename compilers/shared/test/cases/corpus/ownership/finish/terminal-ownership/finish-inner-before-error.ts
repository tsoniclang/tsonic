import { record, notes } from "./boundary";
class Tx {
    @finish commit(this: owned<Tx>): void { record(1); }
    @finish rollback(this: owned<Tx>): void { record(2); }
}
class Group {
    tx: Tx;
    fail: boolean;
    constructor(fail: boolean) { this.tx = new Tx(); this.fail = fail; }
    @finish close(this: owned<Group>): void {
        if (this.fail) { move(this.tx).rollback(); throw new Error("abort"); }
        move(this.tx).commit();
    }
}
export function run(fail: boolean): int32[] {
    try { const g = new Group(fail); move(g).close(); }
    catch (e) { if (e.message === "abort") record(3); }
    return notes();
}
