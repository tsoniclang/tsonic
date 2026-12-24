import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { current } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";

// The order of declarations, imports, modules and roots says nothing. Functions with one name keep their order, because the finding
// for a call that none of them fits is that of one of them. STEP=1 takes all cases, and FIRST other ones.
const step = Number(process.env.STEP ?? 9), first = Number(process.env.FIRST ?? 0);
const orders = {
    reversed: rows => [...rows].reverse(),
    turned: rows => [...rows.slice(rows.length >> 1), ...rows.slice(0, rows.length >> 1)],
    halves: rows => rows.flatMap((_, at) => at < rows.length >> 1 ? [rows[at + (rows.length + 1 >> 1)], rows[at]] : []).concat(rows.length % 2 === 1 ? [rows[rows.length >> 1]] : []),
};

// The statements of a module in another order, or null if there is nothing to move.
function moved(text, order) {
    const file = ts.createSourceFile("module.ts", text, ts.ScriptTarget.Latest, true), rows = [...file.statements];
    if (file.parseDiagnostics.length !== 0 || rows.length < 2) return null;
    const next = order(rows), named = row => ts.isFunctionDeclaration(row) ? row.name?.text : undefined;
    const left = new Map();
    for (const row of rows) if (named(row) !== undefined) left.set(named(row), [...left.get(named(row)) ?? [], row]);
    return next.map(row => named(row) === undefined ? row : left.get(named(row)).shift()).map(row => text.slice(row.getFullStart(), row.end)).join("\n") + "\n";
}

// What is found, without the places. A circle has a finding at each order, but at another of its members.
const summary = ({ accepted, refused, ...other }) => accepted !== undefined ? "accepted " + [...accepted].sort() : refused !== undefined
    ? "refused " + refused.map(row => row.code).sort() : JSON.stringify(other);

test("each order gives the same order of the same rows", () => {
    for (const order of Object.values(orders)) for (let count = 0; count < 9; count += 1) {
        const rows = Array.from({ length: count }, (_, at) => at);
        assert.deepEqual(order(rows).sort((one, two) => one - two), rows);
    }
    assert.equal(moved("function f(): void {}\nconst a = 1;\nfunction f(x: int32): void {}", orders.reversed).replaceAll("\n", ""),
        "function f(): void {}const a = 1;function f(x: int32): void {}");
});

test("a project with its declarations and modules in another order has the same outcome", async () => {
    const wrong = [];
    let count = 0;
    const cases = (await readCases()).filter(({ content }) => !content.limits && !content.cuts && !content.limited && !content.invalid);
    for (const { name, content } of cases.filter((_, at) => at % step === first)) {
        const project = projectOf(content), expected = summary(current.check(project));
        for (const [title, order] of Object.entries(orders)) {
            const texts = project.modules.map(row => row.text === null || row.named ? null : moved(row.text, order));
            if (texts.every(text => text === null) && project.modules.length < 2) continue;
            const modules = project.modules.map((row, at) => texts[at] === null ? row : { ...row, text: texts[at], bytes: Buffer.from(texts[at]) });
            const found = summary(current.check({ ...project, modules: order(modules), roots: order(project.roots) }));
            count += 1;
            if (found !== expected) wrong.push(`${name}, ${title}: ${expected}, and then ${found}`);
        }
    }
    assert.deepEqual(wrong, []);
    assert.ok(count > cases.length / step, count + " projects");
});
