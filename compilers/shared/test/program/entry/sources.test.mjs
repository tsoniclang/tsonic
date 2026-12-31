import * as host from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";
import { portable } from "../../../bootstrap/project.mjs";
import { build, outcomeOf } from "../../cases/current.mjs";
import { limits } from "../../cases/read.mjs";
import { formats, selfBuildSources } from "../../../bootstrap/target-sources.mjs";

const instance = "@tsonic/host";

test("portable platform text is the complete input, including target formatting", async () => {
    const { files, spec } = await portable();
    for (const row of [...spec.modules, formats()]) {
        assert.deepEqual(Object.keys(row).sort(), ["source", "text"]);
        assert.match(row.text, /attr\(native\(/);
        assert.equal(row.text.match(/^attr\(native\(/gm).length, row.text.match(/^export declare function /gm).length);
    }
    for (const row of spec.modules) {
        assert.equal(files.find(file => file.path === row.source).bytes.toString(), row.text);
    }
    assert.doesNotMatch(formats(true).text, /attr\(/);
});

// The sources with the names of the language as a project. `edit` changes the text of a file.
async function own(edit = (path, text) => text, probe = null) {
    const { files, spec } = await portable();
    assert.equal(
        files.some(({ bytes }) => /from "tsonic\//.test(bytes.toString())),
        false,
    );
    // The bootstrap declaration is opaque. Here Value can carry a loan
    // through the rows of the same List that every native compiler uses.
    const list = (await selfBuildSources("utf8")).get("frontend/platform/list.ts");
    assert.equal(typeof list, "string");
    for (const file of files) {
        const text = file.path === "platform/list.ts" ? list : file.bytes.toString();
        file.bytes = Buffer.from(edit(file.path, text));
    }
    const modules = files.map(({ path, bytes }) => ({ instance, module: path, logical: path, path, bytes }));
    if (probe !== null) {
        const path = "reader.ts";
        modules.push({ instance, module: path, logical: path, path, bytes: Buffer.from(probe) });
    }
    const project = {
        modules,
        roots: modules.map(row => [instance, row.module]),
        library: true,
        maps: [],
        limits,
        ambients: ["lang:defaults", "lang:classes", "lang:capabilities"].map(specifier => ({
            instance,
            specifier,
            path: "tsonic.json",
            start: 0,
            end: 1,
        })),
    };
    return { roots: spec.roots, result: host.checkSource(build(host, project)) };
}

test("the compiler accepts its own sources, with the names of the language and without a module of them", async () => {
    const { roots, result } = await own(),
        outcome = outcomeOf(host, result);
    assert.deepEqual(outcome.refused ?? outcome.invalid ?? outcome.limited ?? [], []);
    const modules = host.programModules(result.assembly?.program),
        entries = host.programEntries(result.assembly?.program);
    assert.deepEqual(modules.map(row => [row.instance, row.module]).sort(), roots.map(path => [instance, path]).sort());
    for (const { root, name } of entries) {
        assert.ok(root < modules.length, name);
    }
    const names = new Set(entries.map(row => row.name));
    assert.ok(names.has("checkSource") && names.has("fits"));
});

test("a list in a generic compiler record needs its origin when two inputs can supply it", async () => {
    const path = "core/bodies/expressions.ts";
    const { result } = await own((name, text) =>
        name === path ? text.replace("effects: origins<List<U>, effects>", "effects: List<U>") : text,
    );
    const { refused } = outcomeOf(host, result);
    assert.deepEqual(
        refused?.map(row => [row.code, row.module]),
        [["ORIGIN01", [instance, path]]],
    );
});

test("one changed expression in its sources is refused at its place, and nothing else", async () => {
    const line = "return start <= length && width <= length - start;";
    let start = null;
    const { result } = await own((path, text) => {
        if (path !== "base/order/range.ts") {
            return text;
        }
        assert.equal(text.split(line).length, 2);
        start = text.indexOf(line) + "return ".length;
        return text.replace(line, "return width;");
    });
    assert.notEqual(start, null);
    assert.deepEqual(
        outcomeOf(host, result).refused.map(row => [row.code, row.module, row.start, row.end]),
        [["BODY02", [instance, "base/order/range.ts"], start, start + "width".length]],
    );
});

// Tsonic distinguishes the phantom arguments of a Run. A structural TypeScript check alone cannot test this.
test("only the owning pool reads call inputs and only the owning action carries data", async () => {
    const prelude = `
import type { Program } from "./program/rows/program.js";
import type { Verified } from "./core/bodies/verified.js";
import type { Call } from "./core/operations/call.js";
import { Load, Init, Exchange, CompareExchange, ListAction, listPush, MachineTarget } from "./core/operations/machine.js";
import { relaxed } from "./types/builtins/orders.js";
import type { TypeId } from "./types/rows/type-rows.js";
import type { InstanceId } from "./core/storage/key.js";

export function correct(code: Verified, call: Call): void {
    const input = code.body.taken(code.body.at(call.inputs, 0));
}
`;
    const cases = [
        ["program: Program, call: Call", "program.at(call.inputs, 0)"],
        ["code: Verified, call: Call", "code.at(call.inputs, 0)"],
        ["", "new Init(relaxed)"],
        ["", "new Load(relaxed, relaxed)"],
        ["", "new Load()"],
        ["", "new Exchange(relaxed, relaxed)"],
        ["", "new CompareExchange(relaxed)"],
        ["clone: InstanceId", "new ListAction(listPush, clone)"],
        ["type: TypeId", "new MachineTarget(new ListAction(listPush), type, type)"],
    ];
    const probe =
        prelude +
        cases
            .map(
                ([inputs, expression], i) =>
                    `export function bad${i}(${inputs}): void { const result = ${expression}; }\n`,
            )
            .join("");
    const { result } = await own(undefined, probe);
    const errors = outcomeOf(host, result).refused;
    assert.ok(errors, "the invalid reader was accepted");
    const lines = errors.map(row => {
        assert.deepEqual(row.module, [instance, "reader.ts"]);
        return [probe.slice(0, row.start).split("\n").length, row.code];
    });
    const first = prelude.split("\n").length;
    assert.deepEqual(
        lines,
        cases.map((_, i) => [first + i, i < 2 ? "CALL03" : "CALL02"]),
        JSON.stringify(errors),
    );
});
