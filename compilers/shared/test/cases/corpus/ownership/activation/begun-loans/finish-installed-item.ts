import { record, notes } from "./boundary";
class Tx {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @finish close(this: owned<Tx>): void { record(this.n); }
}
function put(x: mut<Tx | null>, value: owned<Tx>, wasEmpty: boolean): void {
    if (x === null) x = move(value);
    else move(value).close();
    record(wasEmpty ? 1 : 2);
}
export function run(): int32[] {
    let x: Tx | null = null;
    put(x, new Tx(7), x === null);
    if (x !== null) move(x).close();
    return notes();
}
