import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { runMojo, scratch } from "../support/build.mjs";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../build/target.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));
const api = await compileClient("test/selection/machine.ts", {
    contracts: target.contracts,
    roots: ["src/index.ts"],
    hostRoots: ["src/index.ts", "test/program/machine.tsonic.ts"],
});

function checked(text, library, configure) {
    const project = api.createProject(!library);
    api.limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    api.limitAnalysis(project, limits.depth, limits.work, limits.instances);
    api.limitEvaluation(project, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    api.addModule(project, "app", "main.ts", Buffer.from(text));
    api.nameModule(project, "main.ts", "main.ts", "main.ts");
    api.addRoot(project, "app", "main.ts");
    configure?.(project);
    const result = api.checkSource(project);
    if (result.assembly === null) {
        throw Error(JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    }
    return result.assembly;
}

test("the selected executor supplies the hidden input type and each closed carrier reuses its layout", () => {
    const program = checked(
        "class Local { n: int32; constructor() { this.n = 1; } } export function run(x: Local): int32 { return x.n; }",
        true,
    );
    api.addCarriers(program.program.types);
    const options = api.createOptions();
    api.selectEntry(options, 0);
    const selected = api.selectionOf(program, options);
    selected.facts.driver.executor = api.firstInput(program.program, selected);
    assert.equal(api.selectedInput(program.program, options, selected), true);
});

test("the selected application wrapper enters once without constructing a second loop", () => {
    const program = checked("function pump(): void {} export function main(): void { pump(); }", false);
    const options = api.createOptions();
    const selected = api.selectionOf(program, options);
    selected.facts.driver.start = api.otherBody(program.program);
    const { project, diagnostic } = api.selectedEmission(program.program, options, selected);
    assert.equal(diagnostic, null, diagnostic?.message);
    const start = project.files.find(row => row.path === "start.mojo").text;
    assert.match(start, /import pump\b/);
    assert.equal(start.match(/\bprogram\(\)/g)?.length, 1);
    assert.doesNotMatch(start, /Loop\b|newloop|endprogram/);
});

test("the shared machine rows reach the expected storage, cell and atomic functions", () => {
    assert.ok(api.internedCarriers());
    assert.ok(api.validDriverAndConditions());
    assert.ok(api.refuseMalformed());
    const names = [
        "",
        "slotcount",
        "putslot",
        "readslot",
        "editslot",
        "takeslot",
        "takeslot",
        "transferslots",
        "slideslots",
        "endvalue",
        "",
        "",
        "exclusivecell",
        "accesscell",
        "inspectcell",
        "",
        "atomicload",
        "atomicstore",
        "atomicexchange",
        "atomiccompare",
        "atomicadd",
    ];
    for (let i = 0; i < 41; ++i) {
        assert.ok(api.validFixture(i), String(i));
        const { target } = api.machineFixture(i);
        if (i < names.length) {
            assert.equal(api.operationName(target), names[i]);
        }
    }
    assert.ok(!api.validFixture(41));
    for (let i = 0; i <= 5; i++) {
        for (let j = 0; j <= 5; j++) {
            assert.equal(api.validPair(i, j), i < 5 && [0, 1, 4].includes(j), `${i}/${j}`);
        }
    }
});

function address(project) {
    const type = `import { Copy, Plain, ThreadBound } from "lang:capabilities";
        export declare class Address<T extends Plain> implements Copy, ThreadBound {}`;
    api.addModule(project, "app", "address.ts", Buffer.from(type));
    api.nameItems(project, "app", "address.ts", type);
    api.nameItem(project, "Address", "address");
    api.stateFact(project, "address", "whole", 0, "category", "handle");
    api.stateFact(project, "address", "whole", 0, "identity", "yes");
    api.stateFact(project, "address", "whole", 0, "runtime", "pointer.Pointer");
    api.stateFact(project, "address", "type", 0, "storage", "absent");
    api.stateFact(project, "address", "type", 0, "takes", "any");
}

for (const [kind, source] of [
    ["direct", "export function run(x: Address<uint8>): void {}"],
    ["alias", "type Alias = Address<uint8>; export function run(x: Alias): void {}"],
    [
        "generic",
        `function use<T>(x: T): void {}
        export function run(x: Address<uint8>): void { use<Address<uint8>>(x); }`,
    ],
    ["uint32", "export function run(x: uint32): void {}"],
]) {
    test("the closed Word element determines native atomic support for " + kind, () => {
        const integer = kind === "uint32";
        const program = integer
            ? checked(source, true)
            : checked('import { Address } from "./address"; ' + source, true, address);
        const element = api.wordElement(program.program, kind === "generic");
        api.addWord(program.program.types, element);
        const options = api.createOptions();
        api.selectEntry(options, 0);
        const { project, diagnostic } = api.emitMojo(program, options);
        if (integer) {
            assert.equal(diagnostic, null, diagnostic?.message);
            assert.ok(project);
        } else {
            assert.equal(project, null);
            assert.equal(diagnostic.code, "MOJO_WORD");
            assert.match(diagnostic.message, /no native atomic instruction for a raw pointer/);
            assert.match(diagnostic.message, /index or a number/);
        }
    });
}

function nativeError(project) {
    api.mapModule(project, "app", "io", "sys", "io");
    api.describeModule(project, "sys", "io", "std.ffi", "1");
    api.declareType(project, "F", "Failure", "ErrNo", "export declare class Failure");
    api.stateFact(project, "F", "whole", 0, "category", "owner");
    api.stateFact(project, "F", "whole", 0, "release", "platform");
    api.stateFact(project, "F", "whole", 0, "nativeError", "yes");
    api.declareItem(project, "L", "last", "get_errno", "export declare function last(): Failure;");
    api.stateFact(project, "L", "whole", 0, "fails", "no");
    api.stateFact(project, "L", "whole", 0, "reenters", "no");
    api.stateThread(project, "L", "any", 0);
    api.stateRequires(project, "L", "whole", 0, "nothing", null);
}

test("source scalar and error actions preserve values and failure routes in Mojo", () => {
    const program = checked(
        `
        import { Failure as Fault, last } from "io";
        function point(n: uint32): uint32 { return char(n).code; }
        function ascii(c: char): uint8 { return c.code8; }
        function unit(c: char): uint16 { return c.code16; }
        function fail(message: string): void { throw new Error(message); }
        function native(): void { throw last(); }
        export function main(): void {
            if (point(1114111) !== 1114111 || point(57344) !== 57344 || point(55295) !== 55295) throw new Error("point");
            if (ascii(char(127)) !== 127 || unit(char(65535)) !== 65535) throw new Error("narrow");
            let count: int32 = 0;
            try { point(55296); } catch (e) { count += 1; }
            try { point(57343); } catch (e) { count += 1; }
            try { point(1114112); } catch (e) { count += 1; }
            try { ascii(char(128)); } catch (e) { count += 1; }
            try { unit(char(65536)); } catch (e) { count += 1; }
            try { fail("kept"); } catch (e) { if (e.message === "kept") count += 1; }
            try { native(); } catch (e) { count += 1; }
            if (count !== 7) throw new Error("wrong catch");
        }`,
        false,
        nativeError,
    );
    const options = api.createOptions();
    api.linkClass(options, "F", "std.ffi", "ErrNo");
    api.linkFunction(options, "L", "std.ffi", "", "get_errno");
    api.linkNeeds(options, false);
    runApplication(program, "machine-source", options, ["checkedscalar", "conversion", "makefailure", "fromnative"]);
});

function runApplication(program, label, options = api.createOptions(), calls = []) {
    const { project, diagnostic } = api.emitMojo(program, options);
    assert.equal(diagnostic, null, diagnostic?.message);
    const dir = scratch(label);
    for (const file of project.files) {
        const path = join(dir, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.text);
    }
    const output = project.files.map(file => file.text).join("\n");
    for (const call of calls) {
        assert.ok(output.includes(call), call);
    }
    const result = runMojo(join(dir, "start.mojo"), ["-I", resolve("dist/mojo")]);
    assert.equal(result.code, 0, result.errors);
}

test("list calls keep both spread modes and leave the list intact on a failed swap", () => {
    runApplication(
        checked(
            `
        import { move } from "lang:ownership";
        function initial(): int32[] {
            let first: int32[] = [1, 2];
            return [...move(first), 3];
        }
        function longer(xs: int32[]): int32[] { return [...xs, 4]; }
        export function main(): void {
            const source = initial();
            let xs = longer(source);
            xs.reserve(3);
            xs.push(5);
            xs.insert(4, 9);
            xs.swap(0, 5);
            let failed = false;
            try { xs.swap(1, xs.len()); } catch (e) { failed = true; }
            if (!failed || source.len() !== 3 || xs.len() !== 6 || xs[0] !== 5 || xs[1] !== 2) throw new Error("swap");
            const last = xs.pop();
            if (last === null || last !== 1 || xs.remove(4) !== 9) throw new Error("remove");
            xs.resize(6, 7);
            if (xs[5] !== 7 || xs[3] !== 4) throw new Error("grow");
            xs.resize(2, 8);
            if (xs.len() !== 2 || xs[1] !== 2) throw new Error("shrink");
            xs.clear();
            if (xs.len() !== 0 || xs.pop() !== null) throw new Error("empty");
        }`,
            false,
        ),
        "list-actions",
    );
});

test("a writable part and both split results change the same storage", () => {
    runApplication(
        checked(
            `
        import { mut } from "lang:ownership";
        import { Slice } from "lang:collections";
        function edit(xs: mut<int32[]>): void {
            let view: mut<Slice<int32>> = xs.slice(1);
            view.swap(0, 1);
        }
        function halves(xs: mut<int32[]>): void {
            let [left, right]: mut<Slice<int32>> = xs.split(2);
            left[0] = right[0];
            right[1] = left[1];
        }
        export function main(): void {
            let xs: int32[] = [1, 2, 3, 4];
            edit(xs);
            halves(xs);
            const fixed: int32[3] = [1, 2, 3];
            if (fixed.len() !== 3 || xs.slice(1, 3).len() !== 2) throw new Error("length");
            if (xs[0] !== 2 || xs[1] !== 3 || xs[2] !== 2 || xs[3] !== 3) throw new Error("split");
        }`,
            false,
        ),
        "slice-actions",
    );
});

test("whole-place replacement returns the old value and installs the new one", () => {
    runApplication(
        checked(
            `
        import { replace } from "lang:storage";
        export function main(): void {
            let xs: int32[] = [3, 5];
            const old = replace(xs[1], 7);
            if (old !== 5 || xs[0] !== 3 || xs[1] !== 7) throw new Error("element");
            const prior = replace(xs, [9]);
            if (prior.len() !== 2 || prior[1] !== 7 || xs.len() !== 1 || xs[0] !== 9) throw new Error("list");
        }`,
            false,
        ),
        "replace-value",
    );
});

test("clear detaches the list and the last failure in reverse order wins", () => {
    runApplication(
        checked(
            `
        import { drop } from "lang:classes";
        import { mut } from "lang:ownership";
        class Item {
            message: string;
            constructor(message: string) { this.message = message; }
            @drop close(this: mut<Item>): void { throw new Error(this.message); }
        }
        export function main(): void {
            let xs: Item[] = [new Item("first"), new Item("second")];
            let caught = false;
            try { xs.clear(); } catch (e) { caught = e.message === "first"; }
            if (xs.len() !== 0 || !caught) throw new Error("ends");
            xs.clear();
        }`,
            false,
        ),
        "clear-ends",
    );
});

test("ordinary declarations own their fields even with library names", () => {
    runApplication(
        checked(
            `
        class Map {
            count: int32;
            constructor(n: int32) { this.count = n; }
        }
        class Set {
            key: Map;
            constructor() { this.key = new Map(7); }
        }
        export function main(): void {
            let set = new Set();
            set.key.count += 2;
            if (set.key.count !== 9) throw new Error("field");
        }`,
            false,
        ),
        "tables",
    );
});
