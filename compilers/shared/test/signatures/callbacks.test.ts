import { admitAttributes, bindProject, resolveHeaders } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { discovered, entry } from "../fixtures/declarations.ts";
import { projectOf, root } from "../fixtures/project.ts";

const overlaps = (subject: "input" | "result", position: number) => ({ subject, position });

function operation(text: string, ...rows: ReturnType<typeof overlaps>[]) {
    const call = '{ calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }';
    const places: string[] = [];
    let parameter = "";
    for (const { subject, position } of rows) {
        if (subject === "input") {
            parameter = ", { x: native(" + call + ") }";
        } else {
            while (places.length < position) {
                places.push("null");
            }
            places[position] = call;
        }
    }
    const result = places.length ? ", result: [" + places.join(", ") + "]" : "";
    const marker =
        'attr(native({ fails: false, thread: "any", requires: "nothing"' + result + " })" + parameter + "); ";
    const source =
        'import { attr, native } from "lang:attributes"; ' + text.replace("export declare", marker + "export declare");
    const project = projectOf([root()], [entry(source)]);
    const { closure, syntax, reports } = discovered(project);
    const bindings = bindProject(syntax, closure, reports);
    assert.ok(bindings);
    assert.ok(admitAttributes(bindings, reports));
    const headers = resolveHeaders(bindings, reports);
    assert.ok(headers, text);
    if (!reports.hasErrors() && headers.taskCount() !== 0) {
        assert.ok(headers.validate(bindings, reports) || reports.hasErrors());
    }
    if (reports.hasErrors()) {
        return reports.rejection(bindings.syntax()).diagnostics.map(row => row.code);
    }
    assert.ok(headers.finishDomains(bindings, reports) && headers.finishStorage(bindings, reports));
    return headers.publish(reports).refusal(bindings.declarationAt(bindings.count() - 1));
}

const input = (type: string, before = "") => `${before} export declare function op(x: ${type}): void;`;
const result = (type: string, before = "") => `${before} export declare function op(): ${type};`;

test("a function in a field of a record reaches the library like one in a field of a class", () => {
    const box = "class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }";
    for (const type of [
        "{ run: () => void }",
        "{ a: { run: () => void } | null }",
        "Box<() => void>",
        "Box<{ run: () => void }>",
    ]) {
        assert.equal(typeof operation(input(`owned<${type}>`, box)), "string", type);
        assert.equal(operation(input(`owned<${type}>`, box), overlaps("input", 0)), null, type);
    }
    for (const type of ["{ a: int32, b: string }", "{ a: { b: int32 } | null }", "Box<int32>"]) {
        assert.equal(operation(input(`owned<${type}>`, box)), null, type);
        assert.deepEqual(operation(input(`owned<${type}>`, box), overlaps("input", 0)), ["EXTERNAL02"], type);
    }
});

test("the direction of a function in a record is that of the record", () => {
    const writer = "(text: mut<string>) => void",
        held = "class Held { f: " + writer + "; constructor(f: owned<" + writer + ">) { this.f = move(f); } }";
    const refused = "a function with a `mut` input whose calls can overlap is not supported yet";
    for (const row of [`{ f: ${writer} }`, "Held"]) {
        // It comes from the library, so the program calls it.
        assert.equal(operation(input(`owned<(row: ${row}) => void>`, held), overlaps("input", 0)), null, row);
        // It goes to the library.
        assert.equal(operation(input(`owned<() => ${row}>`, held), overlaps("input", 0)), refused, row);
        assert.equal(operation(input(`owned<${row}>`, held), overlaps("input", 0)), refused, row);
    }
    // What the program gives to a function of the library goes to the library.
    assert.equal(
        operation(input(`owned<(row: { f: (call: ${writer}) => void }) => void>`), overlaps("input", 0)),
        refused,
    );
});

test("the places in a record of the result have the order of the text", () => {
    const text = result("{ z: (next: owned<() => void>, n: int32) => void, a: (s: string) => void }");
    assert.equal(typeof operation(text), "string");
    assert.equal(operation(text, overlaps("result", 0)), null);
    // The second place is lent, so it breaks two rules: nothing lent is called later, and it is no function.
    for (const [place, count] of [
        [1, 2],
        [2, 2],
        [3, 1],
    ] as const) {
        assert.deepEqual(operation(text, overlaps("result", place)), Array(count).fill("EXTERNAL02"), String(place));
    }
});

test("a record is opened at each use of its name", () => {
    const text = result("{ z: H, a: { b: H } | null }", "type H = { f: (next: owned<() => void>) => void };");
    assert.equal(typeof operation(text, overlaps("result", 0)), "string");
    assert.equal(operation(text, overlaps("result", 0), overlaps("result", 1)), null);
    assert.deepEqual(operation(text, overlaps("result", 0), overlaps("result", 1), overlaps("result", 2)), [
        "EXTERNAL02",
    ]);
});
