import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sourceModules } from "../scripts/author.mjs";
import { settings as authorSettings } from "../examples/outside/build.mjs";
import * as api from "../dist/index.js";
import { generateHost } from "../scripts/combined.mjs";
import { generateDetached } from "../scripts/generate.mjs";

const outside = new URL("../examples/outside/", import.meta.url);
const settings = JSON.parse(readFileSync(new URL("tsonic.json", outside)));
const pkg = JSON.parse(readFileSync(new URL("package.json", outside)));
const selection = Object.entries(settings.targets.rust.exports);
const libraries = new URL("../../../libs/", import.meta.url);
const platform = new URL("platform/rust/src/", libraries);

function diagnostics(project) {
    api.nativeEnding(project, ".rs");
    const path = "native/diagnostics.rs";
    api.addModule(project, "platform", "diagnostics.ts", readFileSync(new URL("diagnostics.ts", platform)));
    api.mapModule(project, "platform", "./" + path, "native", path);
    api.addDriver(project, "host", "platform", "diagnostics.ts", "raise");
    api.describeModule(project, "native", path, path, readFileSync(new URL(path, platform), "utf8"));
    api.declareBinding(project, "host.Fault", null, "Fault", "class", 0);
    for (const name of ["kind", "code", "name"]) {
        api.declareBinding(project, "host.Fault." + name, "Fault", name, "method", 0);
    }
    for (const name of ["fault", "damaged", "stack"]) {
        api.declareBinding(project, "host." + name, null, name, "function", name === "stack" ? 0 : 1);
    }
}

const packaging = authorSettings(["linux", "macos"]);
export const options = {
    ...packaging,
    sources: sourceModules(fileURLToPath(outside), packaging.sources),
    identity: pkg.name,
    version: pkg.version,
    instance: "project",
};

function example(extra = {}) {
    const project = api.createProject(false);
    api.limitSource(project, 50, 1000000, 200000, 100);
    api.limitAnalysis(project, 1000, 3000000, 1000);
    api.limitEvaluation(project, 100000, 100, 500000);
    api.addModule(project, options.instance, "interval.ts", options.sources.get("interval"));
    for (const [file] of selection) {
        const path = file.slice(4);
        api.addModule(project, options.instance, path, readFileSync(new URL(file, outside)));
        api.addRoot(project, options.instance, path);
    }
    for (const [file, text] of Object.entries(extra)) {
        api.addModule(project, options.instance, file, Buffer.from(text));
        api.addRoot(project, options.instance, file);
    }
    diagnostics(project);
    const checked = api.checkSource(project);
    assert(checked.program, JSON.stringify(checked.diagnostics[0] ?? checked.issue));
    return checked.program;
}

function detached(program, operations) {
    const roles = api.checkedRoles(program);
    assert.deepEqual(
        roles.map(role => role.key),
        ["failure.host"],
    );
    const aliases = api.checkedAliases(program);
    const ids = new Set(aliases.map(row => row.type));
    for (const role of roles) {
        ids.add(role.result);
        for (const id of role.inputs) {
            ids.add(id);
        }
    }
    for (const row of operations) {
        for (const arg of row.inputs) {
            ids.add(arg.type);
        }
        ids.add(row.result.type);
    }
    const shapes = [];
    for (const id of ids) {
        const shape = api.checkedShape(program, id);
        shapes.push(shape);
        for (const part of shape.parts) {
            ids.add(part.type);
        }
    }
    return JSON.parse(JSON.stringify({ operations, shapes, roles, aliases }));
}

function emit(program, operations, extra = {}) {
    const opts = api.createOptions();
    for (const [i, row] of operations.entries()) {
        const names = settings.targets.rust.exports["src/" + row.module] ?? extra[row.module];
        if (row.instance === options.instance && names?.includes(row.name)) {
            api.selectEntry(opts, i);
        }
    }
    const result = api.emitRust(program, opts);
    assert(result.project, JSON.stringify(result.diagnostic));
    return result.project;
}

const program = example();
const operations = api.checkedOperations(program);
export const project = emit(program, operations);
const { manifest } = project;
export const graph = detached(program, operations);
export const command = {
    ...manifest,
    target: "rust",
    start: "lib.rs",
    types: manifest.types.map(({ category, ...type }) => ({
        ...type,
        kind: category,
    })),
};
const expected = generateHost(program, manifest, options);
const actual = generateDetached(graph, command, options);
function checkThreadCoverage() {
    const threads = Object.fromEntries(actual.operations.map(row => [row.key, "any"]));
    const key = actual.operations[0].key;
    const run = rules => generateDetached(graph, command, { ...options, threads: rules });
    assert.throws(() => run({}), /Missing thread rule/);
    assert.throws(() => run({ ...threads, extra: "program" }), /Unknown thread rule/);
    assert.throws(() => run({ ...threads, [key]: "unknown" }), /Invalid thread rule/);
    const restricted = run({ ...threads, [key]: "program" });
    const [entry] = restricted.facts.bindings.filter(row => row.symbol === actual.operations[0].symbol);
    assert.equal(entry.thread, "program");
    assert.equal(restricted.facts.bindings.filter(row => row.thread === "program").length, 1);
}
checkThreadCoverage();
assert.equal(actual.operations.length, selection.flatMap(([, names]) => names).length);
assert.deepEqual(actual.files, expected.files);
assert.deepEqual(actual.facts, expected.facts);
const missingOwner = structuredClone(command);
const owner = missingOwner.types.find(item => item.kind === "class" && item.name === "Credit");
assert.equal(owner.nativeOwner, false);
delete owner.nativeOwner;
assert.throws(() => generateDetached(graph, missingOwner, options), /missing nativeOwner fact/);
const missingCopy = structuredClone(graph);
const credit = missingCopy.shapes.find(item => item.family === "nominal" && item.label === "Credit");
assert.equal(credit.implicit, true);
delete credit.implicit;
assert.throws(() => generateDetached(missingCopy, command, options), /missing implicit copy permission/);
function checkRoles() {
    const [role] = graph.roles;
    const refuse = (roles, error) =>
        assert.throws(() => generateDetached({ ...graph, roles }, command, options), error);
    refuse(null, /Missing checked roles/);
    refuse([], /Missing checked failure.host/);
    refuse([role, role], /Duplicate failure.host/);
    refuse([{ ...role, key: "fault" }], /Unknown checked role/);
    refuse([{ ...role, inputs: [] }], /four inputs/);
    refuse([{ ...role, inputs: role.inputs.toReversed() }], /text, text and never/);
    refuse([{ ...role, result: role.inputs[2] }], /text, text and never/);
    const broken = structuredClone(graph);
    broken.shapes = broken.shapes.filter(row => row.id !== role.inputs[1]);
    assert.throws(() => generateDetached(broken, command, options), /missing checked shape/);
    for (const field of [0, 1]) {
        const wrong = structuredClone(graph);
        // A public operation may use exactly the same union. Isolate damage to the role.
        const union = structuredClone(wrong.shapes.find(shape => shape.id === role.inputs[field]));
        union.id = 1 + Math.max(...wrong.shapes.map(shape => shape.id));
        wrong.shapes.push(union);
        wrong.roles[0].inputs[field] = union.id;
        union.parts[0] = union.parts[1];
        assert.throws(() => generateDetached(wrong, command, options), /failure.host union/);
        union.open = true;
        assert.throws(() => generateDetached(wrong, command, options), /is open/);
    }
    assert.equal(
        actual.shared.get(actual.facts.restore.module),
        'export { raise, damaged as stop } from "platform:diagnostics";\n',
    );
    for (const kind of [-1, 23, 0.5, "Other"]) {
        const [first] = options.resources;
        const resources = [{ ...first, closed: { ...first.closed, kind } }];
        assert.throws(
            () => generateDetached(graph, command, { ...options, resources }),
            /closed-resource failure|invalid failure kind/,
        );
    }
}
checkRoles();

function checkPrivatePaths() {
    const program = example({
        "wire/reader.ts": "export function narrow(x: float32): float32 { return x; }",
        "wire1.ts": "export function wide(x: float64): float64 { return x; }",
    });
    const rows = api.checkedOperations(program);
    const { manifest } = emit(program, rows, { "wire/reader.ts": ["narrow"], "wire1.ts": ["wide"] });
    const { shared, facts } = generateHost(program, manifest, options);
    const { internal } = JSON.parse(shared.get("tsonic.json"));
    const expected = [...shared.keys()]
        .filter(
            path =>
                path.startsWith("src/wire2/") &&
                path.endsWith(".ts") &&
                !path.endsWith(".mojo.ts") &&
                !path.endsWith(".csharp.ts"),
        )
        .map(path => path.slice(4, -3))
        .sort();
    assert.deepEqual(internal, expected.concat(options.internal).sort());
    assert(internal.includes("wire2/reader") && internal.includes("wire2/handles") && internal.includes("wire2/bits"));
    assert(facts.bindings.every(binding => internal.includes(binding.module.slice(4, -3))));
    assert(internal.includes(facts.restore.module.slice(4, -3)));
    const entry = shared.get("src/wire/reader.ts");
    assert.match(entry, /export function narrow/);
    assert.match(entry, /from "\.\.\/wire2\/bits"/);
    assert.match(shared.get("src/wire1.ts"), /export function wide/);
    assert.doesNotMatch(shared.get("src/items.ts"), /handles|Credit/);
    const sources = new Map(options.sources);
    sources.set("wire2/details", Buffer.from("export type Count = uint32;"));
    const moved = generateHost(program, manifest, { ...options, sources });
    assert(moved.shared.has("src/wire3/reader.ts"));
    assert.deepEqual(moved.shared.get("src/wire2/details.ts"), sources.get("wire2/details"));
    assert.match(shared.get("src/credits.ts"), /export \{ Credit \} from "\.\/wire2\/handles"/);
    const types = shared.get("src/wire2/bits.ts").trim().split("\n");
    assert.equal(types.length, 4);
    for (const target of options.consumers) {
        const implementation = shared.get("src/wire2/bits." + target + ".ts");
        for (const line of types) {
            assert(implementation.includes(line.replace("declare ", "").slice(0, -1) + " {"));
        }
    }
}
checkPrivatePaths();

function checkPlacement() {
    const sources = new Map(options.sources);
    sources.set("ranges", Buffer.from('export { include } from "./direct/records";'));
    const readers = { ranges: "direct/records" };
    const internal = ["interval", "direct/records"];
    const moved = generateDetached(graph, command, { ...options, sources, readers, internal });
    assert.deepEqual(moved.shared.get("src/ranges.ts"), sources.get("ranges"));
    assert.match(moved.shared.get("src/direct/records.ts"), /from "\.\.\/wire\/reader"/);
    const installed = JSON.parse(moved.shared.get("tsonic.json"));
    assert(installed.internal.includes("direct/records") && !installed.internal.includes("ranges"));
    assert.deepEqual(moved.facts, actual.facts);
}
checkPlacement();

async function checkNames() {
    const names = "reply: string, reader: string, status: boolean, flag: boolean, error: string";
    const body = "export function stop(" + names + "): string { return status ? reply : reader; }";
    const p = example({ "local.ts": body });
    const roots = api.checkedOperations(p);
    const { manifest } = emit(p, roots, { "local.ts": ["stop"] });
    const output = generateHost(p, manifest, options);
    const locals = output.shared.get("src/local.ts");
    assert(locals.includes("export function stop(" + names + ")"));
    assert(locals.includes("stop as stop_1"));
    assert(locals.includes("flag as flag_1"));
    assert.match(locals, /let reply_1: uint8/);
    assert.match(locals, /const status_1 = unsafe/);
    assert.match(locals, /let reader_1 = response/);
    assert.match(output.shared.get("src/credits.ts"), /function issuePair\(first: int64, second: int64\)/);
    const main = readFileSync(new URL("../examples/consumer/src/main.ts", import.meta.url));
    await checkClient(output, main, ["credits", "items", "intervals"]);
}

async function checkClient(output, main, modules, denied = false) {
    const project = api.createProject(false);
    api.limitSource(project, 50, 1000000, 200000, 100);
    api.limitAnalysis(project, 1000, 3000000, 1000);
    api.limitEvaluation(project, 100000, 100, 500000);
    api.mapModule(project, "sample", "platform:diagnostics", "platform", "diagnostics.ts");
    for (const unit of ["utf8", "utf16", "units"]) {
        const path = "text/" + unit + ".ts";
        api.addModule(project, "common", path, readFileSync(new URL("common/src/" + path, libraries)));
    }
    api.mapModule(project, "sample", "common:text/utf8", "common", "text/utf8.ts");
    for (const [path, text] of output.shared) {
        if (!path.endsWith(".ts")) {
            continue;
        }
        const module = path.slice(4);
        api.addModule(project, "sample", module, Buffer.from(text));
        api.addRoot(project, "sample", module);
    }
    api.addModule(project, "app", "main.ts", Buffer.from(main));
    for (const file of modules) {
        api.mapModule(project, "app", "sample:" + file, "sample", file + ".ts");
    }
    api.addRoot(project, "app", "main.ts");
    diagnostics(project);
    const result = api.checkSource(project);
    if (denied) {
        assert.equal(result.program, null);
        assert.equal(result.diagnostics[0]?.site.module, "main.ts", JSON.stringify(result.diagnostics[0]));
        return;
    }
    assert(result.program, JSON.stringify(result.diagnostics[0] ?? result.issue ?? result.limit));
}
await checkNames();

async function checkTokens(implicit) {
    const marker = implicit ? " implements Copy" : "";
    const input = `import { Copy } from "lang:capabilities";
export class Permit${marker} {
    readonly value: int32;
    constructor(value: int32) { this.value = value; }
}
export function open(value: int32): Permit { return new Permit(value); }
export function inspect(port: Permit): int32 { return port.value; }
export function close(port: Permit): void {}`;
    const program = example({ "lease.ts": input });
    const rows = api.checkedOperations(program);
    const { manifest } = emit(program, rows, { "lease.ts": ["open", "inspect", "close"] });
    const resources = [...options.resources, { ...options.resources[0], retire: "lease.close" }];
    const output = generateHost(program, manifest, { ...options, resources });
    const token = output.shared.get("src/wire/handles.ts");
    const declarations = output.shared.get("src/lease.ts");
    assert.equal(token.includes("class Permit implements Copy"), implicit);
    assert.equal(token.includes("@drop"), !implicit);
    assert.equal(declarations.includes("export function close("), implicit);
    const head = 'import { open, inspect } from "sample:lease";\n';
    const run =
        head +
        `export function run(limit: int32): int32 {
        const port = open(limit);
        if (limit < 0) throw new Error("Negative value");
        return inspect(port);
    }`;
    await checkClient(output, run, ["lease"]);
    const copied =
        head +
        'import { Permit } from "sample:lease";\n' +
        "function use(port: owned<Permit>): int32 { return inspect(port); }\n" +
        "export function duplicate(): int32 { const x = open(1); return use(x) + inspect(x); }";
    await checkClient(output, copied, ["lease"], !implicit);
    if (implicit) {
        return;
    }
    const manual = 'import { close, open } from "sample:lease"; export function end(): void { close(open(1)); }';
    await checkClient(output, manual, ["lease"], true);
}
await checkTokens(false);
await checkTokens(true);

function rejectFailingDrop() {
    const program = example({
        "permit.ts": `export class Permit { constructor() {} }
export function close(token: Permit): void { throw new Error("Cannot retire"); }`,
    });
    const rows = api.checkedOperations(program);
    const { manifest } = emit(program, rows, { "permit.ts": ["close"] });
    const resources = [...options.resources, { ...options.resources[0], retire: "permit.close" }];
    assert.throws(
        () => generateHost(program, manifest, { ...options, resources }),
        /automatic retirement must not fail/,
    );
}
rejectFailingDrop();

async function checkGuard() {
    const input = `import { drop } from "lang:classes";
export class Guard {
    readonly value: int32;
    constructor(value: int32) { this.value = value; }
    @drop release(this: mut<Guard>): void {}
}
export function obtain(n: int32): Guard { return new Guard(n); }
export function observe(g: Guard): int32 { return g.value; }
export function end(g: owned<Guard>): void {}`;
    const program = example({ "guard.ts": input });
    const { manifest } = emit(program, api.checkedOperations(program), { "guard.ts": ["obtain", "observe", "end"] });
    const resources = [...options.resources, { ...options.resources[0], retire: "guard.end" }];
    const generate = data => generateHost(program, data, { ...options, resources });
    const output = generate(manifest);
    const broken = structuredClone(manifest);
    broken.exports.find(row => row.name === "end").types[0] = "&crate::types::Guard";
    assert.throws(() => generate(broken), /needs the public class binding/);
    const use = `import { obtain, observe } from "sample:guard";
export function use(): int32 { const g = obtain(7); return observe(g); }`;
    await checkClient(output, use, ["guard"]);
}
await checkGuard();
