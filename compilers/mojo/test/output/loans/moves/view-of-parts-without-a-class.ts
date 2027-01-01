// A union view is narrowed to parts that have no class in the output: a text, a number and a list.
import { move } from "lang:ownership";
class Row {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Cell {
    readonly value: Row | string | uint32[] | null;
    constructor(value: owned<Row | string | uint32[] | null>) {
        this.value = move(value);
    }
}
function text(value: string | null): uint32 {
    return value === null ? 1 : 2;
}
function list(value: uint32[] | null): uint32 {
    return value === null ? 3 : value.len();
}
function pair(value: string | uint32[] | null): uint32 {
    if (value === null) {
        return 5;
    }
    return is<uint32[]>(value) ? list(value) : text(value);
}
function size(cell: Cell): uint32 {
    const value: borrow<Row | string | uint32[] | null> = cell.value;
    if (is<Row>(value)) {
        return value.n;
    }
    if (is<uint32[]>(value)) {
        return pair(value);
    }
    return text(value) + pair(value);
}
export function main(): void {
    const a = size(new Cell(new Row(7)));
    const b = size(new Cell("x"));
    const c = size(new Cell([1, 2, 3, 4]));
    const d = size(new Cell(null));
    if (a !== 7 || b !== 4 || c !== 4 || d !== 6) {
        throw new Error("size");
    }
}
