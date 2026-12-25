// The releases of a body: which lists it has, which exits need them, and which case of a `try` they are.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { nameAll } from "../../../bootstrap/statements.mjs";
import { build } from "../../cases/current.mjs";
import { projectOf, readCases } from "../../cases/read.mjs";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/ownership/ways.tsonic.ts", { roots: ["src/index.ts"] }); });

const range = count => Array.from({ length: count }, (_, i) => i);

function compile(source, change = project => project) {
    const { program, diagnostics } = api.checkSource(build(api, change(projectOf({ source, library: true }))));
    assert.deepEqual([...diagnostics].map(row => [row.code, row.site.start]), []);
    assert.ok(program !== null);
    return program;
}

// How many lists the bodies have together, without the empty one.
const lists = (program, all) => range(api.bodyCount(program)).reduce((sum, body) => sum + api.listCount(program, api.releasing(program), body, all) - 1, 0);

test("a step whose type has nothing to release is left out, except where the target gives the storage back", () => {
    const plain = compile("class Point { x: int32; constructor(x: int32) { this.x = x; } } export function run(): int32 { const p = new Point(1); return p.x; }");
    assert.equal(lists(plain, false), 0);
    assert.ok(lists(plain, true) > 0);
    const hook = compile("class Point { x: int32; constructor(x: int32) { this.x = x; } @drop end(this: mut<Point>): void { this.x = 0; } } export function run(): int32 { const p = new Point(1); return p.x; }");
    assert.ok(lists(hook, false) > 0);
});

test("each function without a body has the one link with its id, and two or none are seen", () => {
    const text = "export declare function one(): int32; export declare function two(): int32; export declare function three(): int32;";
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from('import { one, two, three } from "./native.js"; export function run(): int32 { return one() + two() + three(); }'));
    api.addModule(project, "app", "native.ts", Buffer.from(text));
    nameAll(api, project, "app", "native.ts", text, ["one", "two", "three"].map(name => ({ id: "native#" + name, name, facts: { fails: false, thread: "any", requires: "nothing" } })));
    api.addRoot(project, "app", "entry.ts");
    const { program, diagnostics } = api.checkSource(project);
    assert.deepEqual([...diagnostics].map(row => [row.code, row.site.start, row.reason]), []);
    const positions = new Map(range(api.externalCount(program)).map(row => [api.externalName(program, row), row]));
    const links = api.links();
    for (const text of ["other", "native#two", "native#one", "native#two"]) api.addLink(links, text);
    const supply = api.supply(program, links), found = name => [api.linkAt(supply, positions.get(name)), api.linkedTwice(supply, positions.get(name))];
    assert.deepEqual(["one", "two", "three"].map(found), [[2, false], [1, true], [null, false]]);
});

test("in every shared case each exit has its list, once with and once without a step for all storage", async () => {
    const wrong = [];
    let bodies = 0;
    for (const { name, content } of await readCases()) {
        if (content.accepted === undefined) continue;
        const { program } = api.checkSource(build(api, projectOf(content)));
        const releasing = api.releasing(program);
        for (const body of range(api.bodyCount(program))) for (const all of [false, true]) {
            const text = api.wrongIn(program, releasing, body, all);
            if (text !== null) wrong.push(`${name} ${body} ${all}: ${text}`);
            bodies += 1;
        }
    }
    assert.deepEqual(wrong.slice(0, 20), []);
    assert.ok(bodies > 5000, String(bodies));
});

test("only the precise release of a known function loses the failure edge", async () => {
    const expected = new Map([
        ["known", ["f", false]], ["constant", ["f", false]], ["nested", ["g", false]], ["three", ["h", false]], ["owned", ["f", false]],
        ["changed", ["g", true]], ["choice", ["f", true]], ["field", ["h", true]], ["list", ["fs", true]],
        ["input", ["f", true]], ["replaced", ["f", true]],
    ]);
    for (const { name, content } of await readCases()) {
        if (!name.startsWith("closures/calls/function-ends:")) continue;
        const key = name.split(":")[1];
        const { program } = api.checkSource(build(api, projectOf(content)));
        const ends = [...api.endings(program)];
        const check = (body, owner, fails) => {
            const observed = ends.filter(row => row.body === body && row.owner === owner);
            assert.ok(observed.length > 0, name + " " + body + " " + owner);
            for (const row of observed) assert.equal(row.fails, fails, name + " " + owner);
        };
        check(key === "input" ? "take" : "first", ...expected.get(key));
        if (key !== "changed") check("second", "g", true);
        if (key === "choice") for (const owner of ["a", "b"]) check("first", owner, false);
        expected.delete(key);
    }
    assert.equal(expected.size, 0);
});
