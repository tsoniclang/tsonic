import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { runMojo, scratch } from "../support/build.mjs";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../scripts/target.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));
const api = await compileClient("test/selection/machine.ts", {
    contracts: target.contracts, roots: ["src/index.ts"], hostRoots: ["src/index.ts", "test/program/machine.tsonic.ts"]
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
    if (result.program === null) throw Error(JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    return result.program;
}

test("the selected executor supplies the hidden input type and each closed carrier reuses its layout", () => {
    const program = checked("class Local { n: int32; constructor() { this.n = 1; } } export function run(x: Local): int32 { return x.n; }", true);
    api.addCarriers(program.types);
    const options = api.createOptions();
    api.selectEntry(options, 0);
    const selected = api.selectionOf(program, options);
    selected.driver.executor = api.firstInput(program, selected);
    assert.equal(api.selectedInput(program, options, selected), true);
});

test("the selected application wrapper enters once without constructing a second loop", () => {
    const program = checked("function pump(): void {} export function main(): void { pump(); }", false);
    const options = api.createOptions();
    const selected = api.selectionOf(program, options);
    selected.driver.start = api.otherBody(program);
    const { project, diagnostic } = api.selectedEmission(program, options, selected);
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
    const names = ["", "slotcount", "putslot", "readslot", "editslot", "takeslot", "takeslot", "transferslots",
        "slideslots", "endvalue", "", "", "exclusivecell", "accesscell", "inspectcell",
        "", "atomicload", "atomicstore", "atomicexchange", "atomiccompare", "atomicadd"];
    for (let i = 0; i < 41; ++i) {
        assert.ok(api.validFixture(i), String(i));
        const { target } = api.machineFixture(i);
        if (i < names.length) assert.equal(api.operationName(target), names[i]);
    }
    assert.ok(!api.validFixture(41));
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 5; j++) {
        assert.equal(api.validPair(i, j), i < 5 && [0, 1, 4].includes(j), `${i}/${j}`);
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
    ["generic", `function use<T>(x: T): void {}
        export function run(x: Address<uint8>): void { use<Address<uint8>>(x); }`],
    ["uint32", "export function run(x: uint32): void {}"],
]) test("the closed Word element determines native atomic support for " + kind, () => {
    const integer = kind === "uint32";
    const program = integer ? checked(source, true) : checked('import { Address } from "./address"; ' + source, true, address);
    const element = api.wordElement(program, kind === "generic");
    api.addWord(program.types, element);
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
    const program = checked(`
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
        }`, false, nativeError);
    const options = api.createOptions();
    api.linkClass(options, "F", "std.ffi", "ErrNo");
    api.linkFunction(options, "L", "std.ffi", "", "get_errno");
    api.linkNeeds(options, false, false, "");
    const { project, diagnostic } = api.emitMojo(program, options);
    assert.equal(diagnostic, null, diagnostic?.message);
    const dir = scratch("machine-source");
    for (const file of project.files) {
        const path = join(dir, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.text);
    }
    const output = project.files.map(file => file.text).join("\n");
    for (const call of ["checkedscalar", "conversion", "makefailure", "fromnative"]) assert.ok(output.includes(call), call);
    const result = runMojo(join(dir, "start.mojo"), ["-I", resolve("dist/mojo")]);
    assert.equal(result.code, 0, result.errors);
});
