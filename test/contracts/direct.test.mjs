import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/host";
import * as reader from "../reader/client.mjs";

const root = api.moduleKey("demo","main.ts");
const limits = api.projectLimits(4,65536,10000,20,128,1000000,256,10000,64,1000000);
const file = (key, text) => api.projectSource(key,"main.ts","src/main.ts",Buffer.from(text),null);
const text = "export function main(): void {}";
const input = api.application(root,[file(root,text)],[],limits,true);

test("the installed checker accepts its own handles and rejects copied and crossed inputs", () => {
    const checked = api.checkSource(input);
    assert.equal(api.outcomeKind(checked),"Accepted");
    assert.equal(api.entryName(checked,0),"main");
    assert.equal(api.entryResult(checked,0),"Void");
    assert.equal(api.entryLinked(checked,0),true);
    assert.throws(() => api.checkedProgram({...checked}));
    for (const key of [{...root},new reader.ModuleKey("demo","main.ts")]) {
        const bad = api.checkSource(api.application(key,[file(root,text)],[],limits,true));
        assert.equal(api.outcomeKind(bad),"Invalid");
        assert.equal(api.inputIssue(bad),"IN01");
        assert.equal(api.inputField(bad),"root");
        assert.throws(() => api.checkedProgram(bad));
    }
    const failed = api.checkSource(api.application(root,[file(root,"export function main(): boolean {}")],[],limits,true));
    assert.equal(api.outcomeKind(failed),"Rejected");
    assert.equal(api.diagnosticPath(failed,0),"src/main.ts");
    assert.throws(() => api.checkedProgram(failed));
});

test("a checked client cannot import a dependency's private sources", () => {
    const dependency = api.moduleKey("library","index.ts");
    const hidden = api.moduleKey("library","hidden.ts");
    const source = 'import { hidden } from "library/hidden"; export function main(): void { hidden(); }';
    const files = [file(root,source),api.source(dependency,"index.ts",Buffer.from("export function visible(): void {}"),null),
        api.source(hidden,"hidden.ts",Buffer.from("export function hidden(): void {}"),null)];
    const mapping = api.mapModule("demo","library",dependency);
    const result = api.checkSource(api.application(root,files,[mapping],limits,true));
    assert.equal(api.outcomeKind(result),"Rejected");
    assert.equal(api.diagnosticPath(result,0),"src/main.ts");
    assert.throws(() => api.checkedProgram(result));
});
