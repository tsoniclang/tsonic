import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSource, EvaluationLimits, Invalid, Limited, ModuleKey, ModuleMapping, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "../reader/client.mjs";

const root = new ModuleKey("package", "entry");
const evaluation = new EvaluationLimits(100, 10, 2000);
const limits = new ProjectLimits(1, 31, 5, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation);
const project = (inputs) => new SourceProject(ProjectRoot.application(root), inputs, [], limits);
const file = (bytes) => new SourceInput(root, "a.ts", "src/a.ts", bytes);

function invalid(input, code, field) {
    const outcome = checkSource(input);
    assert.equal(outcome.kind(), Invalid);
    const issue = outcome.inputIssues().at(0);
    assert.deepEqual([issue.code(), issue.field()], [code, field]);
}

test("untyped projects cannot pass a structural imitation or silently coerce limits or views", () => {
    for (const value of [null, {}, undefined, { ...project([]) }]) invalid(value, "IN01", "project");
    for (const key of [null, {}, new ModuleKey("", "entry"), new ModuleKey("pkg", "\ud800")]) {
        invalid(new SourceProject(ProjectRoot.application(key), [], [], limits), "IN01", "root");
    }
    invalid(new SourceProject(root, [file(new Uint8Array())], [], limits), "IN01", "root");
    for (const keys of [null, {}, [], [null], [new ModuleKey("", "a")], [root, root]]) {
        invalid(new SourceProject(ProjectRoot.library(keys), [file(new Uint8Array())], [], limits), "IN01", "root");
    }
    invalid(project(null), "IN01", "inputs");
    invalid(new SourceProject(ProjectRoot.application(root), [], [], {}), "IN01", "limits");
    for (const amount of [-1, 1.1, Infinity, NaN, 0x100000000, "1", null, undefined]) {
        for (const [index, field] of ["modules", "bytes", "nodes", "diagnostics", "depth", "work", "instances"].entries()) {
            const caps = [1, 31, 5, 0, 128, 21, 1, evaluation];
            caps[index] = amount;
            invalid(new SourceProject(ProjectRoot.application(root), [], [], new ProjectLimits(...caps)), "IN02", field);
        }
        for (const [index, field] of ["evaluationSteps", "evaluationFrames", "evaluationBytes"].entries()) {
            const caps = [100, 10, 2000];
            caps[index] = amount;
            const supplied = new ProjectLimits(1, 31, 5, 0, 128, 21, 1, new EvaluationLimits(...caps));
            invalid(new SourceProject(ProjectRoot.application(root), [], [], supplied), "IN02", field);
        }
    }
    for (const caps of [null, {}, undefined, { ...evaluation }]) {
        const supplied = new ProjectLimits(1, 31, 5, 0, 128, 21, 1, caps);
        invalid(new SourceProject(ProjectRoot.application(root), [], [], supplied), "IN01", "evaluation");
    }
    invalid(new SourceProject(ProjectRoot.application(root), [], [], new ProjectLimits(1, 31, 5, 0, 128, 21, 1)), "IN01", "evaluation");
    invalid(new SourceProject(ProjectRoot.application(root), [], [], new ProjectLimits(1, 31, 5, 0)), "IN02", "depth");
    invalid(new SourceProject(ProjectRoot.application(root), [], [], new ProjectLimits(1, 31, 5, 0, 128)), "IN02", "work");
    invalid(new SourceProject(ProjectRoot.application(root), [], [], new ProjectLimits(1, 31, 5, 0, 128, 21)), "IN02", "instances");
    invalid(project(new Array(1)), "IN03", "row");
    invalid(project([{}]), "IN03", "row");
    invalid(project([new SourceInput(null, "a", "b", new Uint8Array())]), "IN03", "key");
    invalid(project([new SourceInput(root, "", "b", new Uint8Array())]), "IN03", "logicalPath");
    invalid(project([new SourceInput(root, "a", 3, new Uint8Array())]), "IN03", "diagnosticPath");
    const detached = new Uint8Array(4);
    structuredClone(detached, { transfer: [detached.buffer] });
    for (const bytes of [detached, new Uint8Array(new SharedArrayBuffer(4)), new Int8Array(4), [], null]) {
        invalid(project([file(bytes)]), "IN03", "utf8");
    }
});

test("copied and wrong-domain references cannot select even an in-range row", () => {
    const input = project([file(new TextEncoder().encode("export function main(): void {}"))]);
    const program = checkSource(input).program();
    const entry = program.entry(program.root().entry()).value();
    const peer = checkSource(input).program();
    const foreign = peer.entry(peer.root().entry()).value();
    const body = entry.body();
    for (const ref of [null, {}, { ...body }, Object.create(body), 0, entry.resultType(),
        { same() { throw new Error("must not call client code"); } }]) {
        assert.equal(program.contexts(ref).issue().code(), "REF01");
        assert.equal(program.use(ref, foreign.context()).issue().code(), "REF01");
        assert.equal(program.use(foreign.body(), ref).issue().code(), "REF02");
    }
    assert.equal(program.use(body, entry.context()).value().kind(), "Block");
});

test("mapping admission rejects the retired constructor, wrong rows and forged destinations before lookup", () => {
    const selection = ProjectRoot.application(root);
    invalid(new SourceProject(selection, [], limits), "IN08", "mappings");
    const mapping = new ModuleMapping("package", "name", root);
    for (const mappings of [null, {}, [null], [{}], [undefined], new Array(1), [{ ...mapping }],
        [new ModuleMapping("", "name", root)], [new ModuleMapping("package", "", root)],
        [new ModuleMapping("package", "name", null)], [new ModuleMapping("package", "name", { ...root })]]) {
        invalid(new SourceProject(selection, [], mappings, limits), "IN08", "mappings");
    }
    const list = [mapping, mapping];
    Object.defineProperty(list, 0, { get() { assert.fail("read a refused mapping"); } });
    const outcome = checkSource(new SourceProject(selection, [], list, new ProjectLimits(1, 0, 0, 0, 1, 1, 0xffff_ffff, evaluation)));
    assert.equal(outcome.kind(), Limited);
    assert.equal(outcome.limit().dimension(), "work");
    assert.equal(outcome.limit().site().operation(), "inventory");
});

test("prelude choice is Boolean and clients cannot forge or cross program-owned scalar declarations", () => {
    const input = file(new TextEncoder().encode("function id(x:uint32):uint32 {return x;} export function main():void {}"));
    const caps = new ProjectLimits(1, 200, 100, 2, 10, 1000, 0xffff_ffff, evaluation);
    for (const flag of [0, 1, "", "false", null, {}]) {
        invalid(new SourceProject(ProjectRoot.application(root), [input], [], caps, flag), "IN01", "prelude");
    }
    const program = checkSource(new SourceProject(ProjectRoot.application(root), [input], [], caps)).program();
    const entry = program.entry(program.entries().at(0)).value();
    const unit = program.source(program.root().module()).value();
    const result = unit.node(entry.functionNode()).value().children().at(2);
    const scalar = program.use(result, entry.context()).value().core();
    assert.equal(program.core(scalar).value().domain(), "UInt32");
    for (const fake of [{ ...scalar }, Object.create(scalar), result, entry.resultType(), entry.declaration(), { domain: "UInt32" }]) {
        assert.equal(program.core(fake).issue().code(), "REF01");
    }
    assert.equal(program.declaration(scalar).issue().code(), "REF01");
});
