import { operators } from "lang:arithmetic";

interface Named<T> {
    name(): string;
    [operators.index](i: uint32): borrow<T, this>;
}

class Row implements Named<int32> {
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
    return read(new Row(8));
}
