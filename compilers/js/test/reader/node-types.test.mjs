import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import ts from "typescript";
import { allKinds, kindsOf, stated, support, supported } from "../../command/support.mjs";
import { describe, find } from "../../reader/describe.mjs";
import { open } from "../../reader/program.mjs";

const { state } = await import(new URL("statements.mjs", import.meta.resolve("@tsonic/host/build")));

// The compiler refuses a described module as a whole if one text or one statement in it does not fit. So everything that
// the reader says about the provider declarations goes to the frontend at once, with every member.

const root = fileURLToPath(new URL(".", import.meta.resolve("@tsonic/node-js/package.json"))),
    own = "test",
    mostChoices = 16;

function membersOf(program) {
    const names = new Set();
    const visit = node => {
        if (node.name !== undefined && ts.isIdentifier(node.name)) {
            names.add(node.name.text);
        }
        ts.forEachChild(node, visit);
    };
    for (const file of program.getSourceFiles()) {
        visit(file);
    }
    return [...names];
}

// What the frontend knows of an input in one omission: one type, or kinds. The command does the same with the steps.
const everyKind = rows => ({ kinds: [...new Set(rows.flatMap(row => row.kinds ?? kindsOf(row)))] });

function choicesOf(rows) {
    const [written, others] = [rows.filter(row => row.text !== undefined), rows.filter(row => row.text === undefined)];
    return others.length === 0 && written.length > 0 ? written : [...written, everyKind(others)];
}

function omit(project, { id, owner, name, inputs, reason }) {
    if (inputs === null) {
        return api.omitItem(project, id, owner, name, null, reason);
    }
    let lists = inputs.map(choicesOf);
    if (lists.reduce((count, list) => count * list.length, 1) > mostChoices) {
        lists = inputs.map(rows => [everyKind(rows)]);
    }
    const all = lists.reduce((made, list) => made.flatMap(row => list.map(item => [...row, item])), [[]]);
    for (const [number, choice] of all.entries()) {
        const own = number === 0 ? id : id + "." + number;
        api.omitItem(project, own, owner, name, choice.length, reason);
        for (const [position, row] of choice.entries()) {
            if (row.text !== undefined) {
                api.omittedInput(project, own, position, row.text);
            } else if (allKinds.some(kind => !row.kinds.includes(kind))) {
                for (const kind of row.kinds) {
                    api.omittedKind(project, own, position, kind);
                }
            }
            state(
                api,
                project,
                (row.values ?? []).map(value => [stated[typeof value], own, position, value]),
            );
        }
    }
}

function declare(project, row) {
    api.describeModule(project, row.instance, row.module, row.native, row.content);
    for (const item of row.items) {
        api[item.members === undefined ? "declareItem" : "declareType"](
            project,
            item.id,
            item.name,
            item.native,
            item.text,
        );
        for (const member of item.members ?? []) {
            api.declareMember(project, member.id, member.native, member.text);
        }
    }
    for (const { name, id } of row.refers) {
        api.referTo(project, name, id);
    }
    for (const { name, id } of row.passes) {
        api.passOn(project, name, id);
    }
    for (const item of row.omitted) {
        omit(project, item);
    }
    state(api, project, row.facts);
}

function checked(modules, imports) {
    const project = api.createProject(false);
    api.limitSource(project, 4096, 64 * 1024 * 1024, 40_000_000, 20);
    api.limitAnalysis(project, 4096, 2_000_000_000, 1_000_000);
    api.limitEvaluation(project, 10_000_000, 256, 32 * 1024 * 1024);
    const text = imports
        .map(({ specifier, name }, index) => `import { ${name} as name${index} } from "${specifier}";\n`)
        .join("");
    api.addModule(project, own, "main.ts", Buffer.from(text));
    api.addRoot(project, own, "main.ts");
    assert.equal(api.wantedModules(project).rows.length, imports.length);
    for (const row of modules) {
        declare(project, row);
    }
    for (const { specifier, home } of imports) {
        api.mapModule(project, own, specifier, home.instance, home.module);
    }
    const { assembly: program, issue, limit, diagnostics } = api.checkSource(project);
    return { accepted: program !== null, issue, limit, diagnostics };
}

test("the frontend takes every Node description used by the provider", () => {
    const names = readdirSync(join(root, "node-types"), { recursive: true })
        .filter(name => name.endsWith(".d.ts"))
        .map(name => name.slice(0, -5).replaceAll("\\", "/"))
        .sort();
    assert(names.includes("fs/promises") && names.includes("path/posix"));
    const libraries = names.map(name => find(name, root)),
        program = open(libraries);
    const uses = libraries.map(library => ({
        library,
        names: [...(program.exportsOf(library)?.keys() ?? ["anything"])],
    }));
    const modules = supported(describe(root, uses, membersOf(program.program)), support);
    const imports = uses.flatMap(({ library, names }) => {
        const home = modules.find(row => row.libraries.includes(library)),
            there = new Set([...home.items, ...home.passes].map(item => item.name));
        const name = names.find(name => there.has(name));
        return name === undefined ? [] : [{ specifier: library.name, name, home }];
    });
    assert.deepEqual(
        imports.map(row => row.specifier),
        names,
    );
    assert.deepEqual(
        modules.flatMap(row => row.absent ?? []),
        [],
    );
    const { accepted, issue, limit, diagnostics } = checked(modules, imports);
    const item = modules
        .flatMap(row => row.items.flatMap(item => [item, ...(item.members ?? [])]))
        .find(item => item.id === issue?.item);
    assert.deepEqual([issue, limit, diagnostics.length, item?.text], [null, null, 0, undefined]);
    assert.equal(accepted, true);
});
