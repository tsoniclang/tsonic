import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ModuleKey, ProjectLimits, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const point = "class Point implements ImplicitlyCopyable{x:int32;constructor(x:int32){this.x=x;}}";

function refusal(text: string, code: string) {
    const result = check(text);
    assert.equal(result.kind(), Rejected, text);
    const first = result.diagnostics().at(0);
    assert.equal(first.code(), code, text);
    assert.throws(() => result.program());
    return first;
}

test("the opt-in authorizes a real value copy, not a second name for the first Point", () => {
    const body = "export function main():void{let original=new Point(1);let other=original;other.x=2;}";
    const program = check(point + body).program();
    const { use, child, item } = observe(program);
    const main = program.entry(program.root().entry()).value();
    const original = child(main.body(), 0);
    const other = child(main.body(), 1);
    const copied = use(child(other, 1));
    assert.equal(copied.kind(), "LocalCopy");
    assert.equal(copied.local().same(original), true);
    assert.equal(copied.type().same(use(item(0)).type()), true);
    const field = child(child(child(main.body(), 2), 0), 0);
    assert.equal(use(child(field, 0)).local().same(other), true);
    const implementations = child(item(0), 1);
    assert.equal(use(implementations).kind(), "Implements");
    const capability = use(child(implementations, 0));
    const core = capability.core();
    assert.ok(core);
    assert.equal(program.core(core).value().name(), "ImplicitlyCopyable");
    assert.throws(() => capability.type());
    const nominal = program.type(copied.type()).value();
    assert.equal(nominal.nominalCapability(), "ImplicitlyCopyable");
    assert.throws(() => program.type(use(field).type()).value().nominalCapability());
    refusal(point.replace(" implements ImplicitlyCopyable", "") + body, "BODY04");
    refusal(point.replace("ImplicitlyCopyable", "Copyable") + body, "BODY04");
});

test("explicit copy retains its core operation, signature, single read and exact result", () => {
    const input = point.replace("ImplicitlyCopyable", "Copyable") +
        "function clone(item:Point):Point{return (copy)(item);}" + good;
    const program = check(input).program();
    const { child, use, item } = observe(program);
    const clone = program.entry(use(item(1)).entry()).value();
    const call = use(child(child(clone.body(), 0), 0));
    const target = use(child(call.callee(), 0));
    assert.equal(call.kind(), "ExplicitCopy");
    assert.equal(target.kind(), "CopyTarget");
    const operation = call.core();
    assert.ok(operation);
    assert.equal(target.core()?.same(operation), true);
    assert.equal(program.core(operation).value().name(), "copy");
    assert.equal(use(call.argumentAt(0)).kind(), "ParameterRead");
    assert.equal(call.argumentAccess(0), "ReadArgument");
    assert.equal(call.type().same(clone.resultType()), true);
    assert.equal(program.type(clone.resultType()).value().nominalCapability(), "Copyable");
    const signature = program.type(call.callableType()).value();
    assert.equal(signature.resultType().same(signature.parameterType(0)), true);
    assert.throws(() => call.entry());
    refusal(input.replace("(copy)(item)", "item"), "BODY04");
    refusal(input.replace(" implements Copyable", ""), "CAP04");
    refusal(input.replace("(copy)(item)", "copy()"), "CALL02");
});

test("only actual type and value bindings grant the roles, including through a forwarded renamed import", () => {
    const reexport = new SourceInput(new ModuleKey("app", "traits"), "traits.ts", "traits.ts",
        new TextEncoder().encode('export type { Copyable as Duplicate } from "tsonic/core";' +
            'export { copy as duplicate } from "tsonic/core";'));
    const text = 'import {type Duplicate as Can,duplicate as clone} from "./traits.js";' +
        "class Token implements Can{}function take(x:Token):Token{return clone(x);}" + good;
    const program = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text), reexport], [], generous, false)).program();
    const { item, child, use } = observe(program);
    const capability = program.link(child(item(0), 0)).value();
    const action = program.link(child(item(0), 1)).value();
    assert.equal(capability.valueCore(), null);
    assert.equal(action.typeCore(), null);
    const trait = capability.typeCore();
    const intrinsic = action.valueCore();
    assert.ok(trait && intrinsic);
    assert.equal(use(child(child(item(1), 1), 0)).core()?.same(trait), true);
    const take = program.entry(use(item(2)).entry()).value();
    assert.equal(use(child(child(take.body(), 0), 0)).core()?.same(intrinsic), true);
    refusal("class ImplicitlyCopyable{}class Fake implements ImplicitlyCopyable{}" + good, "CAP01");
    refusal("type Copyable=string;class Fake implements Copyable{}" + good, "CAP01");
    const local = "class Token{}function copy(input:Token):Token{return new Token();}" +
        "function take(input:Token):Token{return copy(input);}" + good;
    const ordinary = check(local).program();
    const reader = observe(ordinary);
    const entry = ordinary.entry(reader.use(reader.item(2)).entry()).value();
    assert.equal(reader.use(reader.child(reader.child(entry.body(), 0), 0)).kind(), "SourceCall");
});

test("claims require every actual field, but not phantom arguments, and work across declaration order", () => {
    const shell = "class Shell implements ImplicitlyCopyable{private readonly part:Part|null;constructor(){this.part=null;}}";
    const part = "class Part implements ImplicitlyCopyable{}";
    for (const text of [shell + part, part + shell]) assert.equal(check(text + good).kind(), Accepted);
    const explicit = part.replace("ImplicitlyCopyable", "Copyable");
    const issue = refusal(shell + explicit + good, "CAP03");
    assert.equal(issue.span().start(), shell.indexOf("Part|null"));
    assert.equal(issue.related().at(0).span().start(), shell.indexOf("ImplicitlyCopyable"));
    assert.equal(check(shell.replace("ImplicitlyCopyable", "Copyable") + explicit + good).kind(), Accepted);
    const wrapper = "class Marker<T> implements ImplicitlyCopyable{}@reference class File{}" +
        "function pass(m:Marker<File>):Marker<File>{return m;}";
    assert.equal(check(wrapper + good).kind(), Accepted);
    refusal("class Holder<T> implements Copyable{item:T|null;constructor(){this.item=null;}}" + good, "CAP03");
    refusal("@reference class Line implements Copyable{}" + good, "CAP02");
    refusal("class Unit implements Movable{}function bad(x:Unit):Unit{return copy(x);}" + good, "CAP04");
    refusal("function invalid(value:Copyable):void{}" + good, "CAP01");
});

test("opt-in is canonical, order-independent and never authorizes copying a noncopyable alternative", () => {
    for (const names of ["Copyable,Movable,ImplicitlyCopyable", "ImplicitlyCopyable,Copyable,Movable"]) {
        const text = "class First implements " + names + "{}function f(x:First|null):First|null{return x;}";
        assert.equal(check(text + good).kind(), Accepted);
    }
    const prefix = 'import type {Copyable as C} from "tsonic/core";';
    const duplicate = prefix + "class First implements Copyable,C{}";
    const issue = refusal(duplicate + good, "BIND01");
    assert.equal(issue.span().start(), duplicate.lastIndexOf("C"));
    assert.equal(issue.related().at(0).span().start(), duplicate.lastIndexOf("Copyable"));
    refusal(point + "class Bad{}function mix(x:Point|Bad):Point|Bad{return copy(x);}" + good, "CAP04");
    refusal("class First implements {}" + good, "SYN03");
    refusal("class First{constructor() implements Movable{}}" + good, "SYN03");
});

test("a scalar copy keeps constant bits for a required shift count", () => {
    const input = "export function main():void{const width:uint32=8;let n:uint8=1;n<<=copy(width);}";
    refusal(input, "NUM04");
    assert.equal(check(input.replace("=8", "=7")).kind(), Accepted);
});

test("each refusal before copying a closed union remains a resource outcome, not a copy error", () => {
    const input = point + "function clone(x:Point|null):Point|null{return copy(x);}" + good;
    let passed = false;
    const sites = new Set<number>();
    for (let work = 0; work < 900; work += 1) {
        const result = check(input, new ProjectLimits(1, input.length, 150, 5, 50, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            passed = true;
            break;
        }
        assert.equal(result.kind(), Limited);
        const site = result.limit().site();
        if (site.operation() === "relation") sites.add(site.span()?.start() ?? -1);
        assert.throws(() => result.program());
    }
    assert.equal(passed, true);
    assert.equal(sites.has(input.indexOf("x);")), true);
});

test("read uses, implicit receiver and field copies, and requests for explicit copies remain distinct", () => {
    const wrapper = "class Picture implements ImplicitlyCopyable{ pixel:Point;constructor(){this.pixel=new Point(0);}" +
        "duplicate():Picture{return this;}read():Point{return this.pixel;}" +
        "clone():Picture{return copy(this);} }";
    const program = check(wrapper + point + good).program();
    const { use, item, child } = observe(program);
    const returned = (slot: number) => {
        const member = use(child(item(0), slot));
        return use(child(child(program.entry(member.entry()).value().body(), 0), 0));
    };
    assert.equal(returned(4).kind(), "ReceiverCopy");
    assert.equal(returned(5).kind(), "FieldCopy");
    assert.equal(returned(6).kind(), "ExplicitCopy");
    assert.equal(use(returned(6).argumentAt(0)).kind(), "Receiver");
    refusal(wrapper.replace("ImplicitlyCopyable", "Copyable") + point + good, "BODY04");
});

test("recursive stored claims cannot justify one another, and invalid declarations are checked without calls", () => {
    const cycle = "class Link implements Copyable{item:Link|null;constructor(){this.item=null;}}";
    refusal(cycle + good, "SIG06");
    const steps = 400;
    let text = "class Leaf implements ImplicitlyCopyable{}";
    for (let index = 0; index < steps; index += 1) {
        const prev = index === 0 ? "Leaf" : "Wrap" + (index - 1);
        text = "class Wrap" + index + " implements ImplicitlyCopyable{left:" + prev + "|null;right:" + prev +
            "|null;constructor(){this.left=null;this.right=null;}}" + text;
    }
    const limits = new ProjectLimits(1, text.length + good.length, 30000, 10, 50, 100000, 0xffff_ffff, evaluation);
    assert.equal(check(text + good, limits).kind(), Accepted);
    refusal(text.replace("Leaf implements ImplicitlyCopyable", "Leaf implements Copyable") + good, "CAP03");
    const reversed = text.split(/(?=class )/).reverse().join("");
    assert.equal(check(reversed + good, new ProjectLimits(1, text.length + good.length, 30000, 10, 50,
        100000 + steps * (steps - 1) / 2, 0xffff_ffff, evaluation)).kind(), Accepted);
});
