import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("the classes behind a bound keep, change or lend from their receiver", () => {
    run(`// An interface as a bound: the classes that answer own something, change themselves, or lend from themselves.
interface Rule<T> { leave(this: mut<this>, facts: mut<T[]>, scope: uint32): boolean; body(at: uint32): borrow<T[]>; }
class Loans implements Rule<string> {
    rows: string[]; count: uint32; constructor() { this.rows = []; this.count = 0; }
    leave(this: mut<Loans>, facts: mut<string[]>, scope: uint32): boolean { this.rows.push(\`s\${scope}\`); facts.push("x"); this.count += 1; return scope > 0; }
    body(at: uint32): borrow<string[]> { return this.rows; } }
class Scan implements Rule<uint32> {
    private own: uint32[]; constructor() { this.own = [1]; }
    leave(this: mut<Scan>, facts: mut<uint32[]>, scope: uint32): boolean { this.own.push(scope); facts.push(scope); return true; }
    body(at: uint32): borrow<uint32[]> { return this.own; } }
class Walk<T> { facts: T[]; constructor() { this.facts = []; }
    run<R extends Rule<T>>(this: mut<Walk<T>>, rule: mut<R>, n: uint32): uint32 { let out: uint32 = 0; for (let i: uint32 = 0; i < n; i += 1) { if (!rule.leave(this.facts, i)) { continue; } out += rule.body(i).len(); } return out; } }
class Kept<T, R extends Rule<T>> { readonly rows: borrow<T[], rows>; readonly at: uint32; constructor(rows: T[], at: uint32) { this.rows = rows; this.at = at; } len(): uint32 { return this.rows.len() + this.at; } }
function keep<T, R extends Rule<T>>(rule: R, at: uint32): Kept<T, R> { return new Kept<T, R>(rule.body(at), at); }
export function main(): void {
    let loans = new Loans(); let scan = new Scan(); let a = new Walk<string>(); let b = new Walk<uint32>();
    if (a.run<Loans>(loans, 3) !== 2 + 3 || b.run<Scan>(scan, 2) !== 2 + 3) { throw new Error("run"); }
    if (keep<string, Loans>(loans, 1).len() !== 4 || keep<uint32, Scan>(scan, 1).len() !== 4 || loans.count !== 3) { throw new Error("keep"); }
}
`);
});
