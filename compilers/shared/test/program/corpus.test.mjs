import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "../cases/current.mjs";
import { projectOf, readCases } from "../cases/read.mjs";
import { compileClient } from "./build.mjs";

const range = count => Array.from({ length: count }, (_, i) => i);

test("every program of the corpus has a text for each instance and answers about its loans", async () => {
    const api = await compileClient("test/program/ownership/loans.tsonic.ts", { roots: ["src/index.ts"] });
    let programs = 0;
    for (const { name, content } of await readCases()) {
        if (content.accepted === undefined) {
            continue;
        }
        const program = api.checkSource(build(api, projectOf(content))).assembly?.program ?? null;
        assert.ok(program, name);
        programs += 1;
        try {
            const flow = api.loanFlow(program);
            assert.equal(api.sound(program, flow), true);
            for (const body of range(api.bodyCount(program))) {
                assert.notEqual(api.bodyText(program, body), "");
                const sources = api.loanSources(program, body);
                const uses = api.lastUses(program, sources, body);
                const operations = api.lastOperations(program, sources, body);
                assert.equal(api.size(operations), api.size(uses));
                for (const slot of range(api.slotCount(program, body))) {
                    api.refers(sources, slot, slot);
                }
            }
            for (const type of range(api.typeCount(program))) {
                assert.notEqual(api.typeText(program, type), "");
            }
        } catch (error) {
            throw new Error(name, { cause: error });
        }
    }
    assert.ok(programs > 1000, String(programs));
});

test("client uses distinguish direct declarations and calls made inside their library", async () => {
    const api = await compileClient("test/cases/uses.tsonic.ts", { roots: ["src/index.ts"] });
    const declarations = [
        "export const initial: int32 = 2;",
        "export function inside(): int32 { return 0; }",
        "export function get(n: int32): int32 { return n; }",
        "export function get(n: string): int32 { return inside(); }",
        "export class Box {",
        "    value: int32;",
        '    constructor() { this.value = 0; this.untouched = "kept"; }',
        "    read(): int32 { return this.value; }",
        "    untouched: string;",
        "    @drop finish(this: mut<Box>): void {}",
        "}",
        "export interface Shape { area(): int32; }",
        "export class Tile implements Shape {",
        "    area(): int32 { return 1; }",
        "}",
        "export function first<T>(a: T, b: T): void {}",
        'import { drop } from "lang:classes";',
    ];
    const main = [
        'import { get as alias, Box, initial } from "./public";',
        'import { Shape, Tile, first } from "lib";',
        "function unreachable(): int32 { return alias(1); }",
        "function size(value: Shape): int32 { return value.area(); }",
        "export function main(): void {",
        "    let b = new Box();",
        '    b.value = alias("text");',
        '    if (b.read() !== initial) throw new Error("example");',
        '    if (size(new Tile()) === 0) first<string>("a", "b");',
        "    first<int32>(0, 1);",
        "}",
    ];
    const project = api.createProject(true);
    api.limitSource(project, 20, 100000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    const text = declarations.join("\n");
    api.addModule(project, "lib", "values.ts", Buffer.from(text));
    api.addModule(project, "app", "public.ts", Buffer.from('export { get, Box, initial } from "lib";'));
    api.addModule(project, "app", "main.ts", Buffer.from(main.join("\n")));
    api.mapModule(project, "app", "lib", "lib", "values.ts");
    api.addRoot(project, "app", "main.ts");
    const { assembly, diagnostics } = api.checkSource(project);
    const program = assembly?.program ?? null;
    assert.deepEqual(
        [...diagnostics].map(row => [row.code, row.site.start]),
        [],
    );
    const selected = new Set(),
        indirect = new Set(),
        slots = [];
    for (const row of api.clientUses(program, "app")) {
        if (row.instance !== "lib") {
            continue;
        }
        assert.equal(row.module, "values.ts");
        const line = text.slice(0, row.start).split("\n").length;
        if (row.slot !== null) {
            slots.push([line, row.slot, row.indirect]);
        } else {
            (row.indirect ? indirect : selected).add(line);
        }
    }
    assert.deepEqual(slots, [[12, 0, false]]);
    assert.deepEqual(selected, new Set([1, 4, 6, 7, 8, 10, 16]));
    assert.deepEqual(indirect, new Set([2]));
});

test("a failing base borrows its argument and the skipped index does not", async () => {
    const api = await compileClient("test/program/ownership/loans.tsonic.ts", { roots: ["src/index.ts"] });
    const content = {
        library: true,
        source: [
            "function list(n: int32): int32[] { return [n]; }",
            'function end(log: mut<int32[]>): never { log.push(1); throw new Error("end"); }',
            "function later(log: mut<int32[]>): int32 { log.push(2); return 0; }",
            "export function run(): int32 {",
            "    let before: int32[] = []; let after: int32[] = [];",
            "    return list(end(before))[uint32(later(after))];",
            "}",
        ],
    };
    const program = api.checkSource(build(api, projectOf(content))).assembly?.program ?? null;
    assert.ok(program);
    const flow = api.loanFlow(program);
    const body = range(api.bodyCount(program)).find(i => api.bodyText(program, i) === "run");
    const count = name => {
        const slot = range(api.slotCount(program, body)).find(i => api.slotText(program, body, i) === name);
        assert.notEqual(slot, undefined);
        return api.size(api.lentSteps(flow, api.slotNode(flow, body, slot)));
    };
    assert.equal(count("before"), 1);
    assert.equal(count("after"), 0);
    assert.equal(api.sound(program, flow), true);
});
