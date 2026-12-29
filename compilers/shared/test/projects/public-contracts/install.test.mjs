import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as api from "@tsonic/host";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";

// Only supplied modules are visible to the checker. The client and the public specifier stay fixed.
const client = "export function run(): int32 { return price(); }";
const numbers = 'import { int32 } from "lang:numbers";\n';
const versions = [
    { instance: "ledger-1", module: "prices.ts", text: "export function read(): int32 { return 17; }", expected: 17 },
    {
        instance: "ledger-2",
        module: "table.ts",
        text: "class Rate { cents: int32; constructor() { this.cents = 23; } } export function read(): int32 { return new Rate().cents; }",
        expected: 23,
    },
];

function install(entries, automatic, bindings, providers) {
    const modules = [...entries, ...providers].map(({ instance, module, text }) => ({
        instance,
        module,
        text,
        path: instance + "/src/" + module,
    }));
    const roots = entries.map(({ instance, module }) => [instance, module]);
    const maps = bindings.map(([owner, name, provider]) => [owner, name, [provider.instance, provider.module]]);
    const ambient = Object.fromEntries(entries.map(({ instance }) => [instance, automatic]));
    return build(api, projectOf({ modules, roots, maps, ambient, library: true }));
}

function checked(project) {
    const result = api.checkSource(project);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly?.program);
    return result.assembly?.program;
}

function refused(project) {
    const result = api.checkSource(project);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    assert.equal(result.assembly, null);
    return result.diagnostics.map(({ code, site }) => [code, site.instance, site.module, site.start, site.end]);
}

const entry = text => ({ instance: "app", module: "entry.ts", text });
const checkValue = expected =>
    'import { Error } from "lang:basics";\n' +
    "function verify(): int32 { if (run() !== " +
    expected +
    ') throw new Error("wrong provider"); return run(); }\nconst result = verify();\n';

test("two roots resolve the same explicit alias through re-exports to independent versions with automatic imports disabled", () => {
    const entries = [],
        providers = [],
        bindings = [];
    for (const version of versions) {
        const instance = "client-" + version.instance;
        entries.push({
            instance,
            module: "entry.ts",
            text:
                numbers + 'import { amount as price } from "ledger";\n' + client + "\n" + checkValue(version.expected),
        });
        const facade = {
            instance: version.instance,
            module: "public.ts",
            text: 'export { read as amount } from "./' + version.module + '";',
        };
        providers.push(facade, version);
        bindings.push([instance, "ledger", facade]);
    }
    for (const order of [providers, providers.toReversed()]) {
        const program = checked(install(entries, [], bindings, order));
        const selected = api.programModules(program).map(row => row.instance + "/" + row.module);
        for (const { instance, module } of providers) {
            assert.ok(selected.includes(instance + "/" + module), instance + "/" + module);
        }
    }
});

const old = { instance: "unrelated", module: "old.ts", text: "export function price(): int32 { return 99; }" };
function automatic(source, version, names) {
    const provider = {
        instance: version.instance,
        module: "public.ts",
        text: 'export { read as price } from "./' + version.module + '";',
    };
    return install(
        [entry(source)],
        ["lang:defaults", ...names],
        [
            ["app", "ledger", provider],
            ["app", "js:old", old],
        ],
        [version, provider, old],
    );
}

test("only the selected package supplies the free name and local declarations hide both automatic candidates", () => {
    for (const version of versions) {
        checked(automatic(client + "\n" + checkValue(version.expected), version, ["ledger"]));
        const local = "function price(): int32 { return 8; }\n";
        for (const names of [
            ["ledger", "js:old"],
            ["js:old", "ledger"],
        ]) {
            checked(automatic(local + client + "\n" + checkValue(8), version, names));
            const start = client.indexOf("price");
            assert.deepEqual(refused(automatic(client, version, names)), [
                ["LINK02", "app", "entry.ts", start, start + 5],
            ]);
        }
    }
});

test("an unavailable automatic provider is diagnosed at its setting without falling back to a different package", () => {
    const names = ["lang:defaults", "ledger"];
    const project = install([entry(client)], names, [["app", "js:old", old]], [old]);
    api.answerUnknown(project, "app", "ledger", "ledger is not installed");
    const start = JSON.stringify(names).indexOf('"ledger"');
    assert.deepEqual(refused(project), [["LINK07", "app", "tsonic.json", start, start + 8]]);
});

test("the profile chooses its own slash grammar through a re-export, independently of automatic names", () => {
    const grammar = {
        instance: "width",
        module: "count.ts",
        text: readFileSync(new URL("../../project/grammar.tsonic.ts", import.meta.url), "utf8"),
    };
    const facade = { instance: "width", module: "public.ts", text: 'export { literal as width } from "./count";' };
    const source =
        'function count(): uint32 { return /+++/p; }\nfunction check(): uint32 { if (count() !== 3) throw new Error("grammar"); return count(); }\nconst result = check();';
    const project = install([entry(source)], ["lang:defaults"], [["app", "measure", facade]], [grammar, facade]);
    api.useSlash(project, "app", "measure", "width", "grammar.json", api.settingsSpan(1, 8), api.settingsSpan(10, 15));
    checked(project);
});
