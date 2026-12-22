import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, EvaluationLimits, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const library = 'import {FixedArray,Fin} from "tsonic/collections";';
const parameter = "values:FixedArray<int32,4>";

test("a literal, a dynamic uint32 and a matching Fin all select the declared element", () => {
    const result = check(library + "function read(" + parameter + ",index:uint32,slot:Fin<4>):void{" +
        "values[3];values[index];values[slot];}" + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const callable = program.type(entry.callableType()).value();
    const array = program.type(callable.parameterType(0)).value();
    const element = array.typeArgument(0);
    assert.equal(program.type(element).value().kind(), "Int32");
    for (const [position, mode] of ["Constant", "Dynamic", "Bounded"].entries()) {
        const node = child(child(entry.body(), position), 0);
        const read = use(node);
        assert.equal(read.kind(), "IndexRead");
        assert.equal(read.type().same(element), true);
        assert.equal(read.indexMode(), mode);
        assert.equal(use(child(node, 0)).type().same(callable.parameterType(0)), true);
        const subscript = use(child(node, 1));
        assert.equal(subscript.type().same(callable.parameterType(position === 2 ? 2 : 1)), true);
    }
});

test("the bound applies to literals, known scalar expressions and immutable inputs, not mutable locals", () => {
    for (const count of [3, 4]) {
        const prefix = library + "const external:uint32=" + count + ";function read(" + parameter + "):void{";
        for (const code of [
            "if(false){values[" + count + "];}",
            "values[external];",
            "const first=external;const second=first;values[second];",
            "values[uint32(2)+" + (count - 2) + "];"
        ]) {
            const result = check(prefix + code + "}" + good);
            assert.equal(result.kind(), count === 3 ? Accepted : Rejected, code);
            if (count === 4) assert.equal(result.diagnostics().at(0).code(), "INDEX01", code);
        }
        assert.equal(check(prefix + "let index=external;values[index];}" + good).kind(), Accepted);
    }
});

test("an index cannot borrow the representation of another Fin, int32 or boolean", () => {
    for (const domain of ["Fin<3>", "int32", "boolean"]) {
        const result = check(library + "function read(" + parameter + ",index:" + domain + "):int32{return values[index];}" + good);
        assert.equal(result.kind(), Rejected, domain);
        assert.equal(result.diagnostics().at(0).code(), "INDEX02", domain);
    }
});

test("a symbolic subscript is checked again for the actual caller", () => {
    const generic = library + "function at<N extends comptime<uint32>>(" + parameter + "):int32{return values[N];}";
    for (const index of [3, 4]) {
        const source = generic + "function run(" + parameter + "):int32{return at<" + index + ">(values);}";
        const result = check(source + good);
        assert.equal(result.kind(), index === 3 ? Accepted : Rejected);
        if (index === 4) assert.equal(result.diagnostics().at(0).code(), "INDEX01");
    }
});

test("the identical subscript in distinct union arms refers to the selected storage type", () => {
    const result = check(library + `function alter(a:mut<FixedArray<int32,1>|FixedArray<boolean,1>>):void{
if(is<FixedArray<int32,1>>(a)){const n:int32=a[0];}else{const s:boolean=a[0];}}` + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const branch = child(body, 0);
    for (const [arm, kind] of [[1, "Int32"], [2, "Boolean"]] as const) {
        const value = use(child(child(child(branch, arm), 0), 2));
        assert.equal(value.indexMode(), "Constant");
        assert.equal(program.type(value.storageType()).value().kind(), kind);
        assert.equal(value.type().same(value.storageType()), true);
    }
});

test("an open bound becomes constant only for the selected instance, with every prior cut terminal", () => {
    const text = library + "function at<N extends comptime<uint32>>(a:FixedArray<int32,N>):int32{return a[N-1];}function use(a:FixedArray<int32,4>,b:FixedArray<int32,8>):void{at<4>(a);at<8>(b);}" + good;
    const run = (work: number, steps: number, frames: number, bytes: number) =>
        check(text, new ProjectLimits(1, text.length, 300, 100, 100, work, 100, new EvaluationLimits(steps, frames, bytes)));
    const program = run(352, 8, 2, 768).program();
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(2)).entry()).value().body();
    const target = (slot: number) => program.entry(use(child(child(body, slot), 0)).entry()).value();
    const selected = child(child(target(0).body(), 0), 0);
    const template = program.contexts(item(1)).value().at(0);
    assert.equal(program.use(selected, template).value().indexMode(), "Dynamic");
    for (const slot of [1, 0, 1]) {
        const context = target(slot).context();
        const value = program.use(selected, context).value();
        assert.equal(value.kind(), "IndexCopy");
        assert.equal(value.indexMode(), "Constant");
        const type = program.type(program.use(child(selected, 0), context).value().type()).value();
        assert.equal(program.type(type.typeArgument(1)).value().staticLow(), slot === 0 ? 4 : 8);
    }
    for (const [name, limit] of [["work", 352], ["evaluationSteps", 8], ["evaluationFrames", 2], ["evaluationBytes", 768]] as const) {
        for (let cut = 0; cut < limit; cut += 1) {
            const result = run(name === "work" ? cut : 352, name === "evaluationSteps" ? cut : 8,
                name === "evaluationFrames" ? cut : 2, name === "evaluationBytes" ? cut : 768);
            assert.equal(result.kind(), Limited, name + " " + cut);
            assert.equal(result.limit().dimension(), name);
            assert.equal(result.limit().ceiling(), cut);
            assert.throws(() => result.program());
        }
    }
});

test("known out-of-range index in a closed use reports the subscript, array and concrete demand", () => {
    for (const expression of ["0", "N-1"]) {
        const text = library + "function at<N extends comptime<uint32>>(a:FixedArray<int32,N>):int32{return a[" + expression +
            "];}function use(a:FixedArray<int32,0>):int32{return at(a);}" + good;
        const answer = check(text);
        assert.equal(answer.kind(), Rejected);
        const issue = answer.diagnostics().at(0);
        assert.equal(issue.code(), "INDEX01");
        assert.equal(issue.span().start(), text.indexOf("a[") + 2);
        assert.equal(issue.actual(), expression === "0" ? 0 : 0xffff_ffff);
        assert.equal(issue.expected(), 0);
        assert.equal(issue.related().at(0).span().start(), text.indexOf("a["));
        assert.equal(issue.related().at(1).span().start(), text.indexOf("at(a)"));
    }
});

test("a subscript may not revoke its own array's narrowed payload before acquisition", () => {
    const edit = "function edit(a:mut<FixedArray<int32,4>|null>):uint32{a=null;return 0;}";
    for (const action of ["const n=a[edit(a)];", "a[edit(a)]=1;", "a[edit(a)]+=1;"]) {
        const text = library + edit + "function run(a:mut<FixedArray<int32,4>|null>):void{if(a===null)return;" + action + "}" + good;
        const answer = check(text);
        assert.equal(answer.kind(), Rejected, action);
        const issue = answer.diagnostics().at(0);
        assert.equal(issue.code(), "ACCESS03");
        assert.equal(issue.span().start(), text.indexOf("edit(a)") + 5);
        assert.equal(issue.related().at(0).span().start(), text.indexOf("a["));
    }
});
