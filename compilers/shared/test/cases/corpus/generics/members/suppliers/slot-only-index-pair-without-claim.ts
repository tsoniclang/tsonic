import { operators } from "lang:arithmetic";

interface Indexed<T> {
    [operators.index](i: uint32): borrow<T, this>;
    [operators.indexMut](this: mut<this>, i: uint32): mut<T, this>;
}

class Row {
    value: int32;
    constructor(value: int32) {
        this.value = value;
    }
    [operators.index](i: uint32): borrow<int32, this> {
        return this.value;
    }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> {
        return this.value;
    }
}

function bump<T extends Indexed<int32>>(item: mut<T>): int32 {
    item[0] += 1;
    return item[0];
}

export function run(): int32 {
    let row = new Row(6);
    return bump(row);
}
