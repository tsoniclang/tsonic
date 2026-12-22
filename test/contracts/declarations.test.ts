import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

test("assertions distinguish the owners of every public reference and installed handles", () => {
    const prelude = [
        'import type { CheckedProgram, NodeRef } from "../reader/client.mjs";',
        "declare const program: CheckedProgram;",
        "const entry = program.entry(program.root().entry()).value();",
        "const source = program.source(program.root().module()).value();",
    ];
    const cases: [string, number | null][] = [
        ["const node: NodeRef = entry.body(); program.use(node, entry.context());", null],
        ["program.type(program.type(entry.callableType()).value().parameterType(0));", null],
        ["program.type(program.declaration(entry.declaration()).value().declaredType());", null],
        ["program.declaration(entry.declaration()).value().functionNode();", 2551],
        ["program.declaration(entry.declaration()).value().callableType();", 2339],
        ["program.use(entry.body(), entry.context()).value().resultType();", 2339],
        ["source.node(program.type(entry.callableType()).value().parameterType(0));", 2345],
        ["source.node(entry.resultType());", 2345],
        ["program.type(entry.body());", 2345],
        ["program.entry(entry.context());", 2345],
        ["program.core(entry.declaration());", 2345],
        ["const role = program.use(entry.body(), entry.context()).value().core(); if (role) program.core(role);", null],
        ["const role = program.use(entry.body(), entry.context()).value().core(); if (role) program.declaration(role);", 2345],
        ["program.use(entry.body(), program.root().entry());", 2345],
        ["program.exits(entry.declaration(), entry.context());", 2345],
        ["program.contexts(program.entries().at(0));", 2345],
        ["entry.body().same(entry.resultType());", 2345],
        ["const nodes: typeof source.nodes = program.entries;", 2322],
        ['import { ProjectLimits } from "../reader/client.mjs"; new ProjectLimits(1, 31, 5, 0);', 2554],
        ['import { ProjectLimits } from "../reader/client.mjs"; new ProjectLimits(1, 31, 5, 0, 128);', 2554],
        ['import { ProjectLimits } from "../reader/client.mjs"; new ProjectLimits(1, 31, 5, 0, 128, 21);', 2554],
        ['import { ProjectLimits } from "../reader/client.mjs"; new ProjectLimits(1, 31, 5, 0, 128, 21, 1);', 2554],
        ['import { EvaluationLimits } from "../reader/client.mjs"; new EvaluationLimits(1, 2);', 2554],
        ['import { EvaluationLimits, ProjectLimits } from "../reader/client.mjs"; new ProjectLimits(1, 31, 5, 0, 128, 21, 1, new EvaluationLimits(1, 2, 3));', null],
        ["source.node({ same() { return true; } });", 2345],
        ["new NodeRef(0);", 2673],
        ['import * as api from "@tsonic/host"; declare const p: api.SourceProject; const r = api.checkSource(p); if (r.program) api.programEntries(r.program);', null],
        ['import * as api from "@tsonic/host"; declare const p: api.Program; api.checkSource(p);', 2345],
        ['import * as api from "@tsonic/host"; api.checkSource();', 2554],
        ['import * as api from "@tsonic/host"; api.programModules({});', 2345],
        ['import { References } from "../reader/client.mjs";', 2305],
        ['import { References } from "@tsonic/host/dist/checked/references.js";', 2307],
    ];
    const options: ts.CompilerOptions = {
        strict: true, noEmit: true, types: [], module: ts.ModuleKind.NodeNext,
        target: ts.ScriptTarget.ES2024, lib: ["lib.es2024.d.ts"],
    };
    const host = ts.createCompilerHost(options);
    const clients = new Map<string, string>();
    const expected: [string, number, number][] = [];
    for (const [index, [line, error]] of cases.entries()) {
        const name = resolve("test/contracts/client-" + index + ".mts");
        clients.set(name, [...prelude, line].join("\n"));
        if (error !== null) expected.push([name, prelude.length, error]);
        // The test reader hides the constructor and the import is type-only.
        if (line === "new NodeRef(0);") expected.push([name, prelude.length, 1361]);
    }
    const read = host.readFile;
    host.readFile = file => clients.get(file) ?? read(file);
    const program = ts.createProgram([...clients.keys()], options, host);
    assert.ok(program.getSourceFile(fileURLToPath(new URL("./index.d.ts", import.meta.resolve("@tsonic/host")))));
    const actual = ts.getPreEmitDiagnostics(program).map(issue => {
        if (!issue.file || issue.start === undefined) assert.fail(ts.flattenDiagnosticMessageText(issue.messageText, "\n"));
        return [issue.file.fileName, issue.file.getLineAndCharacterOfPosition(issue.start).line, issue.code];
    });
    assert.deepEqual(actual, expected.sort(([left], [right]) => left.localeCompare(right)));
});
