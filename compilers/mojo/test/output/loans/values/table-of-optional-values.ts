// A generic table lends its values, also where a value is itself absent, and a union of two classes.
class Move {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Text {
    readonly text: string;
    constructor(text: owned<string>) {
        this.text = move(text);
    }
}
class Rows<V> {
    readonly values: V[];
    constructor(values: owned<V[]>) {
        this.values = move(values);
    }
    at(i: uint32): borrow<V, this> {
        return this.values[i];
    }
}
class Table<V> {
    private readonly facts: Rows<V>;
    constructor(values: owned<V[]>) {
        this.facts = new Rows<V>(move(values));
    }
    at(key: uint32): borrow<V, this> {
        return this.facts.at(key);
    }
}
function size(table: Table<Move | Text>, key: uint32): uint32 {
    const row = table.at(key);
    return is<Text>(row) ? (row.text === "abc" ? 3 : 0) : uint32(row.n);
}
export function main(): void {
    const moves = new Table<Move | null>([new Move(4), null]);
    const mixed = new Table<Move | Text>([new Move(7), new Text("abc")]);
    const numbers = new Table<uint32 | null>([null, 6]);
    const move0 = moves.at(0);
    if (move0 === null || move0.n !== 4 || moves.at(1) !== null) {
        throw new Error("optional");
    }
    const six = numbers.at(1);
    if (size(mixed, 0) !== 7 || size(mixed, 1) !== 3 || six === null || six !== 6) {
        throw new Error("mixed");
    }
}
