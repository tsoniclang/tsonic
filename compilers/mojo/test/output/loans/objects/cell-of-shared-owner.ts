// A loan of a place that stays at its address.
import { UnsafeCell, enclose, inspect } from "lang:cell";
import { unsafe } from "lang:unsafe";

class State<T> {
    private readonly data: UnsafeCell<T>;
    constructor(value: owned<T>) {
        this.data = enclose(move(value));
    }
    read(): borrow<T, this> {
        return unsafe(() => inspect(this.data));
    }
}
class Guard<T> {
    private readonly state: borrow<State<T>, state>;
    constructor(state: State<T>) {
        this.state = state;
    }
    read(): borrow<T, this> {
        return this.state.read();
    }
}
class Row {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
export function main(): void {
    const rows = new State<Row>(new Row(3));
    const names = new State<string>("name");
    const guard = new Guard<Row>(rows);
    const text = new Guard<string>(names);
    if (guard.read().n !== 3 || text.read() !== "name") {
        throw new Error("state");
    }
}
