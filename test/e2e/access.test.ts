import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const change = "function advance(value:mut<int32>):void{value+=1;}";
const pixel = `class Pixel{
    red:int32;
    green:int32;
    readonly blue:int32;
    constructor(){this.red=1;this.green=2;this.blue=3;}
    change(this:mut<Pixel>,other:int32):void{this.red=other;}
    inspect(other:mut<int32>):void{other=this.green;}
}`;
const edit = "function edit(left:mut<int32>,right:mut<int32>):void{left=right;}";
const before = "function view(left:int32,right:mut<int32>):void{right=left;}";
const after = "function show(left:mut<int32>,right:int32):void{left=right;}";
const read = "function look(first:int32,second:int32):void{}function read(value:int32):int32{return value;}";
const choose = "function modify(value:mut<int32>):int32{advance(value);return value;}";
const setup = "let sample=new Pixel();let n:int32=3;";
const sample = (body: string) => pixel + change + edit + before + after + read + choose +
    "export function main():void{" + setup + body + "}";

function refuse(input: string, code: string) {
    const result = check(input);
    assert.equal(result.kind(), Rejected, input);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), code, input);
    assert.throws(() => result.program());
    return issue;
}

test("an aliased core convention is type-only; the call and formal agree on the real referent", () => {
    const input = 'import {mut as Change,int32} from "tsonic/core";' +
        "function replace(item:(Change<int32>)):void{item=4;}" +
        "export function main():void{let value:int32=1;replace((value));}";
    const program = checkSource(new SourceProject(ProjectRoot.application(root()), [source(input)], [], generous, false)).program();
    const { use, item, child } = observe(program);
    const edge = program.link(child(item(0), 0)).value();
    const core = edge.typeCore();
    assert.ok(core);
    assert.equal(edge.valueCore(), null);
    assert.equal(program.core(core).value().kind(), "MutableAccess");
    const formal = child(item(1), 1);
    const head = use(child(child(child(formal, 1), 0), 0));
    assert.equal(head.core()?.same(core), true);
    const signature = program.type(use(item(1)).callableType()).value();
    assert.equal(signature.parameterAccess(0), "MutArgument");
    assert.throws(() => signature.parameterAccess(1), RangeError);
    assert.equal(signature.parameterType(0).same(use(formal).type()), true);
    const replace = program.entry(use(item(1)).entry()).value();
    const assignment = child(child(replace.body(), 0), 0);
    assert.equal(use(assignment).kind(), "ReplaceParameter");
    assert.equal(use(child(assignment, 0)).kind(), "ParameterPlace");
    const main = program.entry(program.root().entry()).value();
    const call = use(child(child(main.body(), 1), 0));
    assert.equal(call.argumentAccess(0), "MutArgument");
    assert.throws(() => call.argumentAccess(1), RangeError);
    assert.equal(use(call.argumentAt(0)).type().same(signature.parameterType(0)), true);
});

test("only the resolved outer parameter convention grants exclusive access", () => {
    assert.equal(check("type mut<T>=T;function view(x:mut<int32>):void{}" +
        "export function main():void{view(4);}").kind(), Accepted);
    refuse("type mut<T>=T;" + change + good, "ACCESS01");
    refuse("function reset(x:int32):void{x=0;}" + good, "ACCESS01");
    for (const annotation of ["mut", "mut<mut<int32>>", "mut<int32>|null", "mut<int32,int32>"]) {
        refuse("function invalid(x:" + annotation + "):void{}" + good, "SIG08");
    }
    refuse("type Alias=mut<int32>;" + good, "SIG08");
    refuse("function loan(value:mut<void>):void{}" + good, "SIG01");
});

test("argument conventions survive nested generic aliases, constructors and callback substitution", () => {
    const declarations = change + `type Update<T>=(value:mut<T>)=>void;
    class Visit<T>{
        constructor(run:Update<T>,value:mut<T>){run(value);}
    }`;
    const input = declarations + "export function main():void{let x:int32=1;new Visit<int32>(advance,x);}";
    const program = check(input).program();
    const { use, child } = observe(program);
    const main = program.entry(program.root().entry()).value();
    const call = use(child(child(main.body(), 1), 0));
    assert.equal(call.argumentAccess(0), "ReadArgument");
    assert.equal(call.argumentAccess(1), "MutArgument");
    const signature = program.type(call.callableType()).value();
    const callback = program.type(signature.parameterType(0)).value();
    assert.equal(callback.parameterAccess(0), "MutArgument");
    assert.equal(callback.parameterType(0).same(signature.parameterType(1)), true);
    refuse(input.replace("let x", "const x"), "ACCESS01");
    const wrong = input.replace("value:mut<int32>", "value:int32").replace("value+=1;", "");
    assert.equal(check(wrong).kind(), Rejected);
    assert.equal(check(change + "function advance(x:int32):void{}" + good).kind(), Rejected);
});

test("a writable grant never widens storage, silently creates a temporary or retries a losing overload", () => {
    assert.equal(check(sample("advance(sample.red);advance(((n)));")).kind(), Accepted);
    for (const expr of ["sample.blue", "5", "n+1", "int32(n)", "new Pixel().red", "true?n:n"]) {
        refuse(sample("advance(" + expr + ");"), "ACCESS01");
    }
    refuse(sample("const fixed=new Pixel();advance(fixed.red);"), "ACCESS01");
    refuse(change + "function wrong(x:int32):void{advance(x);}" + good, "ACCESS01");
    const clear = "function clear(x:mut<int32|null>):void{x=null;}";
    const wrong = clear + "export function main():void{let x:int32=1;clear(x);}";
    const issue = refuse(wrong, "ACCESS02");
    assert.equal(issue.span().start(), wrong.lastIndexOf("x"));
    assert.equal(issue.related().at(0).span().start(), wrong.indexOf("x:"));
    assert.equal(check(wrong.replace("x:int32=", "x:int32|null=")).kind(), Accepted);
    const overload = change + "function advance(value:int32|null):void{}";
    refuse(overload + "export function main():void{const x:int32=0;advance(x);}", "ACCESS01");
});

test("lifetime runs through all arguments of its own call only, in source order", () => {
    const valid = "edit(sample.red,sample.green);view(read(n),n);show(n,read(sample.red));" +
        "advance(n);advance(n);view(modify(n),n);n=n+1;sample.red+=sample.green;";
    assert.equal(check(sample(valid)).kind(), Accepted);
    for (const body of ["view(n,n);", "show(n,n);", "edit((n),n);", "show(n,read(n));",
        "look(n,modify(n));", "n+=n;", "sample.red+=read(sample.red);", "n+=modify(n);"]) {
        refuse(sample(body), "ACCESS03");
    }
    refuse(sample("view(n,modify(n));"), "ACCESS01");
    const input = sample("edit(sample.red,(sample.red));");
    const issue = refuse(input, "ACCESS03");
    assert.equal(issue.span().start(), input.lastIndexOf("(sample.red)"));
    assert.equal(issue.related().at(0).span().start(), input.lastIndexOf("edit(") + 5);
});

test("receiver access precedes positional access and uses the selected declaration", () => {
    const program = check(sample("sample.change(n);sample.inspect(n);")).program();
    const { child, use } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    for (const index of [2, 3]) {
        const call = use(child(child(body, index), 0));
        assert.equal(call.receiverAccess(), index === 2 ? "Mut" : "Read");
        assert.equal(call.receiverAccess(), use(call.callee()).receiverAccess());
        assert.equal(call.argumentAccess(0), index === 2 ? "ReadArgument" : "MutArgument");
    }
    refuse(sample("sample.inspect(sample.red);"), "ACCESS03");
    refuse(sample("sample.change(sample.green);"), "ACCESS03");
    refuse(sample("new Pixel().change(0);"), "ACCESS01");
    refuse(sample("const fixed=new Pixel();fixed.change(0);"), "ACCESS01");
});

test("destination stability protects only invalidating prefixes, not disjoint fields", () => {
    const reset = "function reset(value:mut<Pixel>):int32{value=new Pixel();return 2;}";
    const observeWhole = "function observeWhole(value:Pixel):int32{return value.red;}";
    const input = reset + observeWhole;
    assert.equal(check(input + sample("sample.red=observeWhole(sample);sample.red=modify(sample.green);")).kind(), Accepted);
    refuse(input + sample("sample.red=reset(sample);"), "ACCESS03");
    refuse(input + sample("sample.red+=observeWhole(sample);"), "ACCESS03");
    const nested = "class Screen{p:Pixel;constructor(){this.p=new Pixel();}}";
    const owner = "let screen = new Screen();";
    assert.equal(check(nested + sample(owner + "edit(screen.p.red,screen.p.green);")).kind(), Accepted);
    refuse(nested + input + sample(owner + "screen.p.red=reset(screen.p);"), "ACCESS03");
});

test("every access work cut withholds publication and names the original operand", () => {
    const text = change + "export function main():void{let n:int32=1;advance(n);}";
    const sites = new Set<number>();
    let accepted = false;
    for (let work = 0; work < 1000; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 200, 5, 20, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            accepted = true;
            break;
        }
        assert.equal(result.kind(), Limited);
        const site = result.limit().site();
        if (site.operation() === "access") sites.add(site.span()?.start() ?? -1);
        assert.throws(() => result.program());
    }
    assert.equal(accepted, true);
    assert.equal(sites.has(text.indexOf("value+=")), true);
    assert.equal(sites.has(text.lastIndexOf("n)")), true);
});
