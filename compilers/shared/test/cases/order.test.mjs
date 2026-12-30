import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { current } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";

// The order of declarations, imports, modules and roots says nothing. Functions with one name keep their order, because the finding
// for a call that none of them fits is that of one of them. STEP=1 takes all cases, and FIRST other ones.
const step = Number(process.env.STEP ?? 9),
    first = Number(process.env.FIRST ?? 0);
const orders = {
    reversed: rows => [...rows].reverse(),
    turned: rows => [...rows.slice(rows.length >> 1), ...rows.slice(0, rows.length >> 1)],
    halves: rows =>
        rows
            .flatMap((_, at) => (at < rows.length >> 1 ? [rows[at + ((rows.length + 1) >> 1)], rows[at]] : []))
            .concat(rows.length % 2 === 1 ? [rows[rows.length >> 1]] : []),
};

// The statements of a module in another order, or null if there is nothing to move.
function moved(text, order) {
    const file = ts.createSourceFile("module.ts", text, ts.ScriptTarget.Latest, true);
    if (file.parseDiagnostics.length !== 0) {
        return null;
    }
    const rows = [],
        left = new Map();
    let start = 0;
    for (const row of file.statements) {
        // At module level the reader takes a call as a directive candidate.
        // Its subject is the next declaration, even if checking will refuse the name.
        if (ts.isExpressionStatement(row) && ts.isCallExpression(row.expression)) {
            continue;
        }
        const name = ts.isFunctionDeclaration(row) ? row.name?.text : undefined;
        const part = { name, text: text.slice(start, row.end) };
        if (name !== undefined) {
            left.set(name, [...(left.get(name) ?? []), part]);
        }
        rows.push(part);
        start = row.end;
    }
    if (rows.length < 2) {
        return null;
    }
    const moved = order(rows).map(row => (row.name === undefined ? row : left.get(row.name).shift()));
    return moved.map(row => row.text).join("\n") + "\n" + text.slice(start);
}

// What is found, without the places. A circle has a finding at each order, but at another of its members.
const summary = ({ accepted, refused, ...other }) =>
    accepted !== undefined
        ? "accepted " + [...accepted].sort()
        : refused !== undefined
          ? "refused " + refused.map(row => row.code).sort()
          : JSON.stringify(other);

test("each order gives the same order of the same rows", () => {
    for (const order of Object.values(orders)) {
        for (let count = 0; count < 9; count += 1) {
            const rows = Array.from({ length: count }, (_, at) => at);
            assert.deepEqual(
                order(rows).sort((one, two) => one - two),
                rows,
            );
        }
    }
    assert.equal(
        moved("function f(): void {}\nconst a = 1;\nfunction f(x: int32): void {}", orders.reversed).replaceAll(
            "\n",
            "",
        ),
        "function f(): void {}const a = 1;function f(x: int32): void {}",
    );
    const attributed = 'attr(inline);attr(deprecated("a"));function a(): void {}const b = 1;attr(inline);';
    assert.equal(
        moved(attributed, orders.reversed).replaceAll("\n", ""),
        'const b = 1;attr(inline);attr(deprecated("a"));function a(): void {}attr(inline);',
    );
    for (const directive of ["mark(inline);", "meta.attr(inline);", "main();"]) {
        const source = directive + "function a(): void {}const b = 1;";
        assert.equal(
            moved(source, orders.reversed).replaceAll("\n", ""),
            "const b = 1;" + directive + "function a(): void {}",
        );
    }
});

// Exercise the forward binder even when this file falls outside the sample.
test("a computed argument reports the same domain mismatch before and after its formal", async () => {
    const file = new URL("./corpus/generics/instances/combined-conditions/width-cannot-use-text.ts", import.meta.url);
    const text = await readFile(file, "utf8");
    for (const source of [text, ...Object.values(orders).map(order => moved(text, order))]) {
        const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
        const { refused } = current.check(project);
        assert.equal(refused.length, 1, source);
        const [{ code, start, end, related }] = refused;
        assert.equal(code, "KIND03");
        assert.equal(source.slice(start, end), "label<A>");
        assert.deepEqual(related, []);
    }
});

test("a static field resolves its local before or after the callee and the record alias", async () => {
    const names = ["static-field-argument", "static-open-record-field-argument", "open-checked-field", "nested-fields"];
    const folders = ["computed", "open-sizes", "required-values"].map(name => "generics/static/" + name);
    const seen = new Set();
    for (const { name, content } of await readCases(folders)) {
        const id = name.split(":")[1];
        if (!names.includes(id)) {
            continue;
        }
        const project = projectOf(content);
        const expected = current.check(project);
        assert.ok(expected.accepted, name);
        for (const order of Object.values(orders)) {
            const modules = project.modules.map(row => {
                const text = row.text === null ? null : moved(row.text, order);
                return text === null ? row : { ...row, text, bytes: Buffer.from(text) };
            });
            assert.equal(summary(current.check({ ...project, modules })), summary(expected), name);
        }
        seen.add(id);
    }
    assert.deepEqual(seen, new Set(names));
});

test("a refused initializer gives one finding in either order of a shift and its count", async () => {
    const cases = await readCases(["constants/requests/dependencies"]);
    for (const [suffix, code, span] of [
        [":bad-value-in-a-shift", "BODY02", "16"],
        [":missing-shift-count", "BIND04", "missing"],
    ]) {
        const row = cases.find(item => item.name.endsWith(suffix));
        const project = projectOf(row.content);
        for (const order of [rows => rows, orders.reversed]) {
            const modules = project.modules.map(row => {
                const text = moved(row.text, order);
                assert.ok(text);
                return { ...row, text, bytes: Buffer.from(text) };
            });
            const { refused } = current.check({ ...project, modules });
            assert.deepEqual(
                refused.map(issue => issue.code),
                [code],
            );
            const { start, end } = refused[0];
            assert.equal(modules[0].text.slice(start, end), span);
        }
    }
});

test("a project with its declarations and modules in another order has the same outcome", async () => {
    const wrong = [];
    let count = 0;
    const cases = (await readCases()).filter(
        ({ content }) => !content.limits && !content.cuts && !content.limited && !content.invalid,
    );
    for (const { name, content } of cases.filter((_, at) => at % step === first)) {
        const project = projectOf(content),
            expected = summary(current.check(project));
        for (const [title, order] of Object.entries(orders)) {
            const texts = project.modules.map(row => (row.text === null ? null : moved(row.text, order)));
            if (texts.every(text => text === null) && project.modules.length < 2) {
                continue;
            }
            const modules = project.modules.map((row, at) =>
                texts[at] === null ? row : { ...row, text: texts[at], bytes: Buffer.from(texts[at]) },
            );
            const found = summary(current.check({ ...project, modules: order(modules), roots: order(project.roots) }));
            count += 1;
            if (found !== expected) {
                wrong.push(`${name}, ${title}: ${expected}, and then ${found}`);
            }
        }
    }
    assert.deepEqual(wrong, []);
    assert.ok(count > cases.length / step, count + " projects");
});
