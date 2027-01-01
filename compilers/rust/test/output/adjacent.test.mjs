import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit } from "./source.mjs";

const source = `
class Row { readonly position: uint32; constructor(position: uint32) { this.position = position; } }
class Left { readonly n: int32; constructor(n: int32) { this.n = n; } }
class Right { readonly t: string; constructor(t: string) { this.t = t; } }
class Holder { readonly item: Left | Right; constructor(item: owned<Left | Right>) { this.item = move(item); } }
export class Table {
    rows: Row[]; calls: uint32[];
    constructor() { this.rows = [new Row(4), new Row(5)]; this.calls = []; }
    lookup(at: uint32): uint32 | null { if (at > 9) { throw new Error("lookup"); } return at < 2 ? at : null; }
    pick(at: uint32): Left | Right { if (at > 9) { throw new Error("pick"); } return at === 0 ? new Left(1) : new Right("r"); }
    at(i: uint32): borrow<Row, this> { if (i > 9) { throw new Error("at"); } return this.rows[i]; }
    note(this: mut<Table>, n: uint32): void { if (n > 90) { throw new Error("note"); } this.calls.push(n); }
}
function add(rows: mut<Row[]>, row: owned<Row>): void { rows.push(move(row)); }
function sides(item: Left | Right): int32 { return is<Left>(item) ? item.n : 7; }
class Work {
    table: mut<Table>; readonly size: uint32;
    constructor(table: mut<Table>, size: uint32) { this.table = table; this.size = size; }
    go(this: mut<Work>, other: Table): void { this.table.note(other.at(0).position); add(this.table.rows, new Row(this.size)); note(this.table, 8); }
}
function note(table: mut<Table>, n: uint32): void { table.calls.push(n); }
export function table(): Table { return new Table(); }
export function there(t: Table, i: uint32, ok: boolean): boolean { return ok && t.lookup(i) !== null; }
export function left(t: Table, i: uint32, ok: boolean): boolean { return ok || is<Left>(t.pick(i)); }
export function moved(t: Table, i: uint32): uint32 { return t.at(i).position + 1; }
export function ordered(t: Table, log: mut<Table>, i: uint32): uint32 { const before = log.calls[0]; log.note(t.at(i).position); return t.at(i).position + before; }
export function again(t: mut<Table>): void { const first: borrow<Row> = t.rows[0]; add(t.rows, new Row(first.position)); }
export function work(t: mut<Table>, other: Table): void { let w = new Work(t, 6); w.go(other); }
function sum(h: Holder, other: Left): int32 { return sides(h.item) + sides(other); }
export function seen(one: boolean): int32 { const h = new Holder(one ? new Left(3) : new Right("x")); const other = new Left(0); return sum(h, other); }
`;

const part = (text, name) =>
    text.split(/\n(?=(?:    )?pub(?:\(crate\))? fn )/).find(item => item.includes("fn " + name));

test("results of calls stay in the operand that uses them", () => {
    const { project, diagnostic } = emit(source);
    assert.equal(diagnostic, null);
    const text = project.files.find(f => f.path === "app/main.rs").text;
    assert.match(part(text, "there("), /Ok\(ok && t\.lookup\(i\)\?\.is_some\(\)\)/);
    assert.match(part(text, "left("), /Ok\(ok \|\| matches!\(t\.pick\(i\)\?, LeftOrRight::Left\(_\)\)\)/);
    assert.match(part(text, "moved("), /Ok\(t\.at\(i\)\?\.position \+ 1u32\)/);
    assert.match(part(text, "go("), /self\.table\.note\(other\.at\(0u32\)\?\.position\)\?;/);
    assert.match(part(text, "go("), /add\w*\(&mut self\.table\.rows, Row::new\(self\.size\)\);/);
    assert.match(part(text, "go("), /note\(self\.table, 8u32\);/);
    checkClient(
        project,
        `
        use library::*;
        let mut a = table();
        let b = table();
        assert!(there(&b, 1, true)? && !there(&b, 2, true)? && !there(&b, 99, false)?);
        assert!(left(&b, 0, false)? && !left(&b, 1, false)? && left(&b, 99, true)?);
        assert_eq!(moved(&b, 1)?, 6);
        work(&mut a, &b)?;
        again(&mut a)?;
        assert_eq!(ordered(&b, &mut a, 1)?, 9);
        assert!(there(&b, 99, true).is_err());
        assert_eq!((seen(true), seen(false)), (3, 7));`,
    );
});

test("a loan out of the changed place keeps its name before the call", () => {
    const { project } = emit(source);
    const text = part(project.files.find(f => f.path === "app/main.rs").text, "again(");
    assert.match(text, /let \w+ = Row::new\(first\.position\);/);
});

test("the loan of a stored union is one method of its enum", () => {
    const { project } = emit(source);
    const text = project.files.map(f => f.text).join("\n");
    assert.equal(text.split("pub fn view(&self) -> LeftOrRightLoan<'_>").length, 2);
    assert.match(part(text, "sum("), /\.view\(\)/);
});

test("a view method borrows the field reached through an optional owner", () => {
    const { project, diagnostic } = emit(
        source +
            `
export function projected(present: boolean, left: boolean): int32 {
    const owner: Holder | null = present ? new Holder(left ? new Left(6) : new Right("x")) : null;
    return owner === null ? -1 : sides(owner.item);
}`,
    );
    assert.equal(diagnostic, null);
    checkClient(
        project,
        "assert_eq!(library::projected(false,true),-1);assert_eq!(library::projected(true,true),6);assert_eq!(library::projected(true,false),7);",
    );
});
