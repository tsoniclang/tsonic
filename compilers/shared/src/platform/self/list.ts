// A list with rows. The shared compiler is written with these functions and not with `T[]`.
export class List<Value> {
    rows: Value[];

    constructor() {
        this.rows = [];
    }
}

export function createList<Value>(): List<Value> {
    return new List<Value>();
}

export function rowCount<Value>(list: List<Value>): uint32 {
    return list.rows.len();
}

export function rowAt<Value>(list: List<Value>, position: uint32): borrow<Value, list> {
    return list.rows[position];
}

export function editRow<Value>(list: mut<List<Value>>, position: uint32): mut<Value, list> {
    return list.rows[position];
}

export function appendRow<Value>(list: mut<List<Value>>, item: owned<Value>): void {
    list.rows.push(move(item));
}

// The item goes behind the last row, changes places with the old one, and that one is taken away.
export function exchangeRow<Value>(list: mut<List<Value>>, position: uint32, item: owned<Value>): origins<Value, list> {
    const last = list.rows.len();
    if (position >= last) {
        let unused: Value[] = [move(item)];
        unused.clear();
        throw new Error("Invalid list position");
    }
    list.rows.push(move(item));
    list.rows.swap(position, last);
    return list.rows.remove(last);
}

// The old row is released with a list of its own: an element of a list needs nobody who finishes it, and a `Value` alone could.
export function replaceRow<Value>(list: mut<List<Value>>, position: uint32, item: owned<Value>): void {
    let old: Value[] = [exchangeRow(list, position, move(item))];
    old.clear();
}

export function swapRows<Value>(list: mut<List<Value>>, first: uint32, second: uint32): void {
    list.rows.swap(first, second);
}

export function popRow<Value>(list: mut<List<Value>>): Value {
    const count = list.rows.len();
    if (count === 0) {
        throw new Error("Empty list");
    }
    return list.rows.remove(count - 1);
}
