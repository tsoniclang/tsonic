import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected, checkSource, ExternalModule, ExternalOperation, ExternalParameter, SourceInput,
    SourceProject, ProjectRoot } from "../reader/client.mjs";
import { check, generous, good, root } from "../fixtures/consumer.ts";

const input = new ExternalParameter("None","None",false,"Never","None",null);
const nonmin = new ExternalParameter("None","None",false,"Never","ExcludeSignedMinimum",null);
const retain = new ExternalParameter("None","None",true,"Retained","None",null);
const address = new ExternalParameter("Replace","Replace",false,"Never","None",null);
const callback = new ExternalParameter("None","None",false,"DuringCall","None",null);
type Signature = [string, ExternalParameter[]];
const abs:Signature = ["abs(x:int32):int32",[nonmin]];

function project(signatures:Signature[], body:string, affine = false) {
    let text = "";
    const operations:ExternalOperation[] = [];
    for (const [signature, parameters] of signatures) {
        operations.push(new ExternalOperation(text.length, parameters, "MayFail",
            affine ? "CallingThread" : "Independent", true, null));
        text += "export declare function " + signature + ";\n";
    }
    text += body + good;
    const key = root();
    const module = new ExternalModule(key,"reviewed-v1",text,operations);
    const unit = new SourceInput(key,"entry.ts","src/entry.ts",new TextEncoder().encode(text),module);
    return checkSource(new SourceProject(ProjectRoot.application(key),[unit],[],generous,true));
}
function rejects(signatures:Signature[], body:string, code:string, affine = false) {
    const result = project(signatures,body,affine);
    assert.equal(result.kind(),Rejected,body);
    assert.throws(() => result.program());
    const diagnostic = result.diagnostics().at(0);
    assert.equal(diagnostic.code(),code,body + " at " + diagnostic.span().start());
}

test("only the selected unsafe overload needs a local acknowledgement", () => {
    const overloads:Signature[]=[abs,["abs(x:boolean):boolean",[input]]];
    const source= `
        function f(x:int32):int32|null {
            if (x===-2147483648) return null;
            return unsafe(() => abs(x));
        }
        function g(flag:boolean):boolean { return abs(flag); }`;
    assert.equal(project(overloads,source).kind(),Accepted);
    rejects(overloads,"function f(x:int32):int32 { return abs(x); }","UNSAFE01");
    rejects(overloads,"function g():boolean { return unsafe(() => abs(true)); }","UNSAFE02");
});
for (const [name, body, code] of [
    ["known signed minimum","function f():int32 { return unsafe(() => abs(-2147483648)); }","UNSAFE03"],
    ["escaping the precondition","function f():(v:int32)=>int32 { return abs; }","UNSAFE01"],
    ["nested input","function f(x:int32):int32 { return unsafe(() => abs(abs(x))); }","UNSAFE01"],
    ["nested callback","function f(x:int32):int32 { const cb=():int32=>abs(x); return unsafe(() => abs(cb())); }","UNSAFE01"],
    ["ordinary same-named operation",`
        function unsafe(cb:()=>int32):int32 { return cb(); }
        function f(x:int32):int32 { return unsafe(() => abs(x)); }`,"UNSAFE01"],
    ["a callback variable","function f(cb:()=>int32):int32 { return unsafe(cb); }","UNSAFE02"],
    ["an unrelated receiver","function f(x:int32):int32 { return unsafe(() => x.abs()); }","FIELD04"],
] as const) {
    test("a binding cannot borrow authority from " + name, () => rejects([abs],body,code));
}
test("a bare declaration and missing permission fail independently", () => {
    const fake = check("export declare function abs(x:int32):int32;" + good);
    assert.equal(fake.kind(),Rejected);
    assert.equal(fake.diagnostics().at(0).code(),"EXTERNAL01");
    rejects([abs],"function f(n:int32):int32 { return abs(n); }","UNSAFE01");
});

for (const effect of ["readFile","clock","random","native","abs"]) {
    const unsafe = effect === "abs";
    const signature:Signature = unsafe ? abs : [effect + "(x:int32):int32",[input]];
    const call = unsafe ? "unsafe(() => abs(1))" : effect + "(1)";
    for (const indirect of [false,true]) {
        test("required evaluation rejects " + effect + (indirect ? " through a helper" : " directly"), () => {
            const source = `function invoke():int32 { return ${call}; }
                function f():int32 { return comptime(${indirect ? "invoke()" : call}); }`;
            rejects([signature],source,"CONST03");
        });
    }
}

test("retained access cannot come from a synchronous grant", () => {
    rejects([["store(cb:()=>int32):void",[retain]]],"","EXTERNAL02");
    rejects([["store(x:mut<int32>):void",[new ExternalParameter("Replace","None",true,"Never","None",null)]]],"","EXTERNAL02");
    rejects([["read(x:int32):int32",[address]]],"","EXTERNAL02");
    rejects([["read(x:int32):int32",[callback]]],"","EXTERNAL02");
    const keep:Signature=["keep(f:owned<()=>int32>):void",[retain]];
    rejects([keep],"function f(x:int32):void { keep(() => x); }","ORIGIN02");
    assert.equal(project([keep],"function f(x:owned<int32>):void { keep(move(() => x)); }").kind(),Accepted);
});

test("the source rejects a caller-visible alias to a provider's temporary storage", () => {
    const signature:Signature=["place(x:mut<int32>):mut<int32>",[address]];
    rejects([signature],"function f(x:mut<int32>):mut<int32> { let n=1; return place(n); }","ORIGIN02");
});

test("thread-affine cleanup cannot cross a transfer boundary through a helper", () => {
    const text=`
        function close():void { local(); }
        class Handle { @drop release(this:mut<Handle>):void { close(); } }
        function send<T extends Sendable>(x:T):void {}
        function f(h:Handle):void { send<Handle>(h); }`;
    const external:Signature=["local():void",[]];
    // The drop contract needs a nonthrowing operation on either thread.
    const throwing = text.replace("local();","try { local(); } catch (e) {}");
    assert.equal(project([external],throwing).kind(), Accepted);
    rejects([external],throwing,"SEND01",true);
});
