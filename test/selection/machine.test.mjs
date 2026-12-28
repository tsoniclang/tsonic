import assert from "node:assert/strict";
import test from "node:test";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../scripts/target.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));
const api = await compileClient("test/selection/machine.ts", {
    contracts: target.contracts, roots: ["src/index.ts"], hostRoots: ["src/index.ts", "test/program/machine.tsonic.ts"]
});

function checked(text, library) {
    const project = api.createProject(!library);
    api.limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    api.limitAnalysis(project, limits.depth, limits.work, limits.instances);
    api.limitEvaluation(project, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    api.addModule(project, "app", "main", Buffer.from(text));
    api.nameModule(project, "main.ts", "main.ts", "main.ts");
    api.addRoot(project, "app", "main");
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
    const pointers = ["addressload", "addressstore", "addressexchange", "addresscompare"];
    for (let i = 0; i < 41; ++i) {
        assert.ok(api.validFixture(i), String(i));
        const { target } = api.machineFixture(i);
        if (i < names.length) assert.equal(api.operationName(target, false), names[i]);
        if (i >= 16 && i < 20) assert.equal(api.operationName(target, true), pointers[i - 16]);
    }
    assert.ok(!api.validFixture(41));
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 5; j++) {
        assert.equal(api.validPair(i, j), i < 5 && [0, 1, 4].includes(j), `${i}/${j}`);
    }
});
