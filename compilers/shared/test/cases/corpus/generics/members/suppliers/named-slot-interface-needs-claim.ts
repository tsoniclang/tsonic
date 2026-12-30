import { operators } from "lang:arithmetic";

interface Named<T> {
    name(): string;
    [operators.index](i: uint32): borrow<T, this>;
}

class Row {
    value: int32;
    constructor(value: int32) {
        this.value = value;
    }
    name(): string {
        return "row";
    }
    [operators.index](i: uint32): borrow<int32, this> {
        return this.value;
    }
}

function read<T extends Named<int32>>(item: T): int32 {
    return item[0];
}

export function run(): int32 {
    return read<Row>(new Row(7));
}
