import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("an answer that lends a part of its receiver is read and kept", () => {
    run(`interface Codes { body(at: uint32): borrow<Body, this>; }
class Body { n: uint32; names: string[]; constructor(n: uint32) { this.n = n; this.names = []; } }
class Held implements Codes { private readonly rows: Body[]; constructor() { this.rows = [new Body(1), new Body(2)]; } body(at: uint32): borrow<Body, this> { return this.rows[at]; } }
class One implements Codes { private readonly one: Body; constructor() { this.one = new Body(9); } body(at: uint32): borrow<Body, this> { return this.one; } }
class Keep { readonly body: borrow<Body, body>; constructor(body: Body) { this.body = body; } }
function plain(b: Body, more: uint32): uint32 { return b.n + more; }
function sum<C extends Codes>(codes: C): uint32 { const k = new Keep(codes.body(0)); return k.body.n + plain(codes.body(1), 10); }
function last<C extends Codes>(codes: C): uint32 { return plain(codes.body(1), 1); }
export function main(): void { if (sum<Held>(new Held()) !== 13 || sum<One>(new One()) !== 28 || last<Held>(new Held()) !== 3) { throw new Error("sum"); } }
`);
});

test("the old element of an exchange ends when nothing takes it", () => {
    run(`class Change<K, V> { key: origins<K, key>; value: origins<V, value>; names: string[]; constructor(key: owned<K>, value: owned<V>) { this.key = move(key); this.value = move(value); this.names = []; } }
import { replace } from "lang:storage";
function exchange<T>(rows: mut<T[]>, at: uint32, value: owned<T>): origins<T, rows | value> { if (at >= rows.len()) { throw new Error("at"); } return replace(rows[at], move(value)); }
class Learned<K, V> { private rows: (Change<K, V> | null)[]; private marks: string[]; constructor() { this.rows = [null, null]; this.marks = []; }
    learn(this: mut<Learned<K, V>>, at: uint32, key: owned<K>, value: owned<V>): void { let change = new Change<K, V>(move(key), move(value)); exchange<Change<K, V> | null>(this.rows, at, move(change)); this.marks.push("m"); }
    count(): uint32 { let n: uint32 = 0; for (const row of this.rows) { if (row !== null) { n += 1; } } return n * 10 + this.marks.len(); } }
class Job { names: string[]; task: Task<void> | null; constructor() { this.names = ["j"]; this.task = null; } }
export function main(): void {
    let a = new Learned<uint32, string>(); a.learn(0, 1, "x"); a.learn(0, 2, "y"); a.learn(1, 2, "y"); let b = new Learned<string, Job>(); b.learn(1, "k", new Job()); b.learn(1, "k", new Job());
    if (a.count() !== 23 || b.count() !== 12) { throw new Error(\`\${a.count()} \${b.count()}\`); }
}
`);
});

test("so does one that only C# has to end", () => {
    run(`import { drop } from "lang:classes";
class Change<K, V> { key: origins<K, key>; value: origins<V, value>; names: string[]; constructor(key: owned<K>, value: owned<V>) { this.key = move(key); this.value = move(value); this.names = []; } }
import { replace } from "lang:storage";
function exchange<T>(rows: mut<T[]>, at: uint32, value: owned<T>): origins<T, rows | value> { if (at >= rows.len()) { throw new Error("at"); } return replace(rows[at], move(value)); }
function made<K, V>(key: owned<K>, value: owned<V>): origins<Change<K, V>, key | value> { return new Change<K, V>(move(key), move(value)); }
class Close { names: string[]; constructor() { this.names = ["c"]; } @drop private close(this: mut<Close>): void { this.names.push("z"); } }
class Learned<K, V> { private rows: (Change<K, V> | null)[]; private marks: string[]; constructor() { this.rows = [null, null]; this.marks = []; }
    learn(this: mut<Learned<K, V>>, at: uint32, key: owned<K>, value: owned<V>): void { let held: string[] = ["h"]; let close = new Close(); close.names.push("i"); if (at > 7) { throw new Error("far"); } if (at === 6) { this.marks.push("six"); } else { const known = made<K, V>(move(key), move(value)); exchange<Change<K, V> | null>(this.rows, at, move(known)); this.marks.push(held[0]); } }
    count(): uint32 { let n: uint32 = 0; for (const row of this.rows) { if (row !== null) { n += 1; } } return n * 10 + this.marks.len(); } }
class Job { names: string[]; constructor() { this.names = ["j"]; } }
export function main(): void {
    let a = new Learned<uint32, string>(); a.learn(0, 1, "x"); a.learn(0, 2, "y"); a.learn(1, 2, "y"); let b = new Learned<string, Job>(); b.learn(1, "k", new Job()); b.learn(1, "k", new Job());
    if (a.count() !== 23 || b.count() !== 12) { throw new Error(\`\${a.count()} \${b.count()}\`); }
}
`);
});

test("and one that can fail at its end", () => {
    run(`import { drop } from "lang:classes";
class Change<K, V> { key: origins<K, key>; value: origins<V, value>; names: string[]; constructor(key: owned<K>, value: owned<V>) { this.key = move(key); this.value = move(value); this.names = []; } }
import { replace } from "lang:storage";
function exchange<T>(rows: mut<T[]>, at: uint32, value: owned<T>): origins<T, rows | value> { if (at >= rows.len()) { throw new Error("at"); } return replace(rows[at], move(value)); }
function made<K, V>(key: owned<K>, value: owned<V>): origins<Change<K, V>, key | value> { return new Change<K, V>(move(key), move(value)); }
class Close { names: string[]; constructor() { this.names = ["c"]; } @drop private close(this: mut<Close>): void { this.names.push("z"); } }
class Learned<K, V> { private rows: (Change<K, V> | null)[]; private marks: string[]; constructor() { this.rows = [null, null]; this.marks = []; }
    learn(this: mut<Learned<K, V>>, at: uint32, key: owned<K>, value: owned<V>): void { let held: string[] = ["h"]; let close = new Close(); close.names.push("i"); if (at > 7) { throw new Error("far"); } if (at === 6) { this.marks.push("six"); } else { const known = made<K, V>(move(key), move(value)); exchange<Change<K, V> | null>(this.rows, at, move(known)); this.marks.push(held[0]); } }
    count(): uint32 { let n: uint32 = 0; for (const row of this.rows) { if (row !== null) { n += 1; } } return n * 10 + this.marks.len(); } }
class Job { names: string[]; task: Task<void> | null; constructor() { this.names = ["j"]; this.task = null; } }
export function main(): void {
    let a = new Learned<uint32, string>(); a.learn(0, 1, "x"); a.learn(0, 2, "y"); a.learn(1, 2, "y"); let b = new Learned<string, Job>(); b.learn(1, "k", new Job()); b.learn(1, "k", new Job());
    if (a.count() !== 23 || b.count() !== 12) { throw new Error(\`\${a.count()} \${b.count()}\`); }
}
`);
});
