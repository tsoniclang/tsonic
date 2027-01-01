import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../support/generated-program.mjs";

// The names of all definitions that come from one authored class.
function definitions(code, name) {
    const found = code.matchAll(new RegExp(`\\b(?:class|struct) (${name}(?:_\\d+|[A-Z]\\w*)?)(?=[<\\s:])`, "g"));
    return [...new Set([...found].map(match => match[1]))];
}

const planned = `import { drop } from "lang:classes";
class Counted {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Counted>): void { }
}
class Plain {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
}
`;

test("a map has one definition for values without an end and one for values with an end", () => {
    const code = run(`import { Map, Set } from "common:collections";
${planned}
export function main(): void {
    let numbers = new Map<uint32, uint32>();
    let texts = new Map<uint32, string>();
    let names = new Map<string, string>();
    let plain = new Map<string, Plain>();
    let counted = new Map<uint32, Counted>();
    let nested = new Map<string, Set<uint32>>();
    for (let i: uint32 = 0; i < 20; i += 1) {
        numbers.set(i, i + 1);
        texts.set(i, "a");
        names.set("k", "v");
        plain.set("p", new Plain(3));
        counted.set(i, new Counted(4));
        nested.set("s", new Set<uint32>());
    }
    numbers.remove(3);
    texts.remove(3);
    counted.remove(3);
    if (numbers.len() !== 19 || texts.len() !== 19 || counted.len() !== 19) throw new Error("size");
    if (numbers[4] !== 5 || texts[4] !== "a" || names["k"] !== "v") throw new Error("value");
    if (plain["p"].n !== 3 || counted[4].n !== 4 || nested["s"].len() !== 0) throw new Error("object");
    numbers.clear();
    counted.clear();
    if (numbers.len() + counted.len() !== 0) throw new Error("clear");
}`);
    for (const name of ["Rows", "Order", "Map"]) {
        const found = definitions(code, name);
        assert.ok(found.length <= 2, `${name}: ${found.join(", ")}`);
    }
});

test("methods with finally blocks have one definition for all applications", () => {
    const code = run(`${planned}
class Rows<V> {
    private data: V[];
    used: uint32;
    constructor() { this.data = []; this.used = 0; }
    put(this: mut<Rows<V>>, value: owned<V>): void { this.data.push(move(value)); this.used += 1; }
    private last(this: mut<Rows<V>>): void {
        this.used -= 1;
        if (this.used === 100) throw new Error("last");
    }
    clear(this: mut<Rows<V>>): void {
        try { while (this.used > 2) this.last(); }
        finally {
            try { if (this.used !== 0) this.last(); }
            finally { this.used = 0; }
        }
    }
}
export function main(): void {
    let first = new Rows<Plain>();
    let second = new Rows<string>();
    let third = new Rows<uint32>();
    for (let i: int32 = 0; i < 5; i += 1) {
        first.put(new Plain(i));
        second.put("x");
        third.put(1);
    }
    first.clear();
    second.clear();
    third.clear();
    if (first.used + second.used + third.used !== 0) throw new Error("rows");
}`);
    const found = definitions(code, "Rows");
    assert.equal(found.length, 1, found.join(", "));
});

test("a change of one field leaves a read of another field without a copy", () => {
    run(`class Row {
    name: string;
    count: uint32;
    constructor(name: owned<string>) { this.name = move(name); this.count = 0; }
}
function update(count: mut<uint32>): uint32 { count += 1; return count; }
function rename(row: mut<Row>): uint32 { row.name = "changed"; return 1; }
function compare(name: string, count: uint32): boolean { return name === "first" && count === 1; }
export function main(): void {
    let row = new Row("first");
    if (!compare(row.name, update(row.count))) throw new Error("disjoint");
    if (!compare(row.name, rename(row))) throw new Error("whole");
}`);
});
