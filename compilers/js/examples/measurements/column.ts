class Column {
    value: mut<int32>;

    constructor(value: mut<int32>) {
        this.value = value;
    }

    add(this: mut<Column>, amount: int32): void {
        this.value += amount;
    }
}

export function adjust(row: mut<int32[8]>, index: uint32, amount: int32): void {
    let column = new Column(row[index]);
    column.add(amount);
}
