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
    return list.rows.count;
}

export function rowAt<Value>(list: List<Value>, position: uint32): borrow<Value, list> {
    return list.rows[position];
}

export function editRow<Value>(list: mut<List<Value>>, position: uint32): mut<Value, list> {
    return list.rows[position];
}

export function appendRow<Value>(list: mut<List<Value>>, item: owned<Value>): void {
    list.rows.add(move(item));
}

// The item goes behind the last row, changes places with the old one, and that one is taken away.
export function exchangeRow<Value>(list: mut<List<Value>>, position: uint32, item: owned<Value>): origins<Value, list> {
    const last = list.rows.count;
    if (position >= last) {
        const _unused: Value[] = [move(item)];
        throw new Error("Invalid list position");
    }
    list.rows.add(move(item));
    list.rows.exchange(position, last);
    return list.rows.remove(last);
}

// The old row is released with a list of its own: an element of a list needs nobody who finishes it, and a `Value` alone could.
export function replaceRow<Value>(list: mut<List<Value>>, position: uint32, item: owned<Value>): void {
    const _old: Value[] = [exchangeRow(list, position, move(item))];
}

export function swapRows<Value>(list: mut<List<Value>>, first: uint32, second: uint32): void {
    list.rows.exchange(first, second);
}

export function popRow<Value>(list: mut<List<Value>>): Value {
    const count = list.rows.count;
    if (count === 0) {
        throw new Error("Empty list");
    }
    return list.rows.remove(count - 1);
}
