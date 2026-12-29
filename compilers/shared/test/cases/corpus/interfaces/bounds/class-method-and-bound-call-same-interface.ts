interface Counter {
    add(this: mut<this>, n: int32): int32;
}
class Cell implements Counter {
    count: int32;
    constructor(count: int32) {
        this.count = count;
    }
    add(this: mut<Cell>, n: int32): int32 {
        this.count += n;
        return this.count;
    }
}
function direct(cell: mut<Cell>, n: int32): int32 {
    return cell.add(n);
}
function bounded<T extends Counter>(item: mut<T>, n: int32): int32 {
    return item.add(n);
}
export function f(n: int32): int32 {
    let cell = new Cell(0);
    const first = direct(cell, n);
    const second = bounded(cell, n);
    return first * 100 + second;
}