// A change of one field leaves a read of another field without a copy. A change of the whole row needs one.
// copies: 1
class Row {
    name: string;
    count: uint32;
    constructor(name: owned<string>) {
        this.name = move(name);
        this.count = 0;
    }
}
function update(count: mut<uint32>): uint32 {
    count += 1;
    return count;
}
function rename(row: mut<Row>): uint32 {
    row.name = "changed";
    return 1;
}
function compare(name: string, count: uint32): boolean {
    return name === "first" && count === 1;
}
export function main(): void {
    let row = new Row("first");
    if (!compare(row.name, update(row.count))) {
        throw new Error("other field");
    }
    if (!compare(row.name, rename(row))) {
        throw new Error("whole row");
    }
}
