import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, type CheckedProgram, Limited, ModuleKey, type NodeRef, ProjectLimits,
    ProjectRoot, Rejected, SourceInput, SourceProject } from "@tsonic/host";
import { evaluation, check, generous, good, root, source } from "../fixtures/consumer.ts";

function observe(program: CheckedProgram) {
    const unit = program.source(program.root().module()).value();
    const children = (node: NodeRef) => unit.node(node).value().children();
    const use = (node: NodeRef) => {
        const contexts = program.contexts(node).value();
        assert.equal(contexts.count(), 1);
        return program.use(node, contexts.at(0)).value();
    };
    const item = (index: number) => children(unit.root()).at(index);
    return { unit, children, use, item };
}

test("classes are nominal declarations; normalized arguments retain their order across transparent aliases", () => {
    const text = "type Flip<L,R> = Pair<R,L>; type First = Flip<Pair<string,boolean>,string>;" +
        "class Pair<A,B> {} class Other<A,B> {} type Second = Pair<string,Pair<string,boolean>>;" +
        "type Third = Other<string,Pair<string,boolean>>; type Fourth = Pair<Pair<string,boolean>,string>;";
    const program = check(text + good).program();
    const { item, use } = observe(program);
    const pair = use(item(2));
    assert.equal(pair.kind(), "Class");
    const declaration = program.declaration(pair.declaration()).value();
    assert.equal(declaration.name(), "Pair");
    assert.equal(declaration.exported(), false);
    assert.equal(declaration.referenceDecorator(), null);
    assert.equal(declaration.typeParameterCount(), 2);
    const template = program.type(pair.type()).value();
    assert.equal(template.kind(), "Nominal");
    assert.equal(template.nominalDeclaration().same(pair.declaration()), true);
    assert.equal(template.typeArgumentCount(), 2);
    for (const position of [0, 1]) {
        const slot = template.typeArgument(position);
        assert.equal(slot.same(use(declaration.typeParameter(position)).type()), true);
        assert.equal(program.type(slot).value().variableOwner().same(pair.declaration()), true);
    }
    assert.throws(() => template.typeArgument(2), RangeError);
    assert.throws(() => template.alternativeCount());
    const first = use(item(1)).type();
    assert.equal(first.same(use(item(4)).type()), true);
    assert.equal(first.same(use(item(5)).type()), false);
    assert.equal(first.same(use(item(6)).type()), false);
    const nested = program.type(program.type(first).value().typeArgument(1)).value();
    assert.equal(nested.nominalDeclaration().same(pair.declaration()), true);
    assert.equal(program.type(nested.typeArgument(1)).value().kind(), "Boolean");
    assert.equal(program.entries().count(), 1);
    assert.throws(() => pair.entry());
    assert.equal(check(text + good).program().declaration(pair.declaration()).issue().code(), "REF02");
});

test("a renamed core decorator and a class both survive remote links, including a separate type-only edge", () => {
    const peer = new SourceInput(new ModuleKey("app", "classes"), "classes.ts", "classes.ts",
        new TextEncoder().encode('export { reference as identity } from "tsonic/core"; export class Peer {}'));
    const text = 'import { identity as ref, Peer } from "./classes.js"; import type { Peer as P } from "./classes.js";' +
        "@ref export class Box<T> {} export @r\\u0065f class Other {} type A = Box<P>; type B = Box<Peer>;" +
        "function same(left:A,right:B):boolean { return left === right; }" + good;
    const result = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text), peer], [], generous, false));
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { unit, children, item, use } = observe(program);
    const link = program.link(children(item(0)).at(0)).value();
    const role = link.valueCore();
    assert.ok(role);
    assert.equal(program.core(role).value().kind(), "ReferenceDecorator");
    assert.equal(link.typeCore(), null);
    assert.equal(link.valueCount(), 0);
    const mixed = program.link(children(item(0)).at(1)).value();
    const only = program.link(children(item(1)).at(0)).value();
    assert.equal(mixed.valueCount(), 1);
    assert.equal(mixed.valueCore(), null);
    assert.equal(only.valueCount(), 0);
    assert.equal(only.typeDeclaration()?.same(mixed.valueAt(0)), true);
    assert.equal(mixed.typeDeclaration()?.same(mixed.valueAt(0)), true);
    assert.throws(() => mixed.valueAt(1), RangeError);
    for (const index of [2, 3]) {
        const declaration = program.declaration(use(item(index)).declaration()).value();
        const decorator = declaration.referenceDecorator();
        assert.ok(decorator);
        assert.equal(declaration.exported(), true);
        assert.equal(unit.node(declaration.nameNode()).value().name(), index === 2 ? "Box" : "Other");
        assert.equal(decorator.same(children(item(index)).at(0)), true);
        assert.equal(use(decorator).kind(), "Decorator");
        const operand = children(decorator).at(0);
        assert.equal(use(operand).kind(), "DecoratorName");
        assert.equal(unit.node(operand).value().name(), "ref");
        assert.equal(use(operand).core()?.same(role), true);
        assert.equal(use(decorator).core()?.same(role), true);
        assert.throws(() => use(decorator).entry());
    }
    assert.equal(use(item(4)).type().same(use(item(5)).type()), true);
    assert.equal(program.entries().count(), 2);
});

test("decorator authority comes only from the actual value binding, never a name or a call", () => {
    const header = "@reference class Link {}";
    const disabled = checkSource(new SourceProject(ProjectRoot.application(root()), [source(header + good)], [], generous, false));
    assert.equal(disabled.diagnostics().at(0).code(), "BIND05");
    assert.equal(check("type reference = boolean;" + header + good).kind(), Accepted);
    const forged = check(header + "function reference():void {}" + good).diagnostics().at(0);
    assert.equal(forged.code(), "BIND05");
    assert.equal(forged.span().start(), 1);
    assert.equal(forged.related().at(0).span().start(), header.length + "function ".length);
    for (const [input, code] of [
        ["@checked class Box {}", "BIND05"], ["@int32 class Box {}", "BIND05"],
        ["@missing class Box {}", "BIND05"], ["@reference() class Box {}", "SYN06"],
        ["@reference @reference class Box {}", "BIND01"], ["@reference function f():void {}", "SYN06"],
        ["import type {reference} from 'tsonic/core';" + header, "LINK05"],
        ["function f():void { reference(); }", "BODY05"],
    ]) {
        const result = check(input + good);
        assert.equal(result.kind(), Rejected, input);
        assert.equal(result.diagnostics().at(0).code(), code, input);
    }
});

test("class and type namespaces, strict identity and argument arity are checked, not inferred from structure", () => {
    for (const [input, code] of [
        ["class Box {} class Box {}", "BIND01"], ["type Box = boolean; class Box {}", "BIND01"],
        ["class Box {} function Box():void {}", "BIND01"], ["function Box():void {} class Box {}", "BIND01"],
        ["class Box<T,T> {}", "BIND01"], ["class Box<T> {} type T = Box;", "SIG03"],
        ["class Box {} type T = Box<boolean>;", "SIG04"], ["class Box {} function test():void {Box();}", "BODY05"],
        ["class A {} function test(x:A):boolean {return x === x;}", "BODY03"],
        ["@reference class A {} @reference class B {} function test(x:A,y:B):boolean {return x !== y;}", "BODY03"],
        ["@reference class A {} function test(x:A):A {return x;}", "BODY04"],
        ["class A {} type B = A; function f(x:A):void {} function f(y:B):void {}", "BIND01"],
    ]) {
        const result = check(input + good);
        assert.equal(result.kind(), Rejected, input);
        assert.equal(result.diagnostics().at(0).code(), code, input);
    }
    assert.equal(check("class A {} class B {} function f(x:A):void {} function f(y:B):void {}" + good).kind(), Accepted);
});

test("a class and its decorator have no partial publication at any syntax cut", () => {
    const text = "@reference class Node {}" + good;
    for (let limit = 0; limit <= 9; limit += 1) {
        const result = check(text, new ProjectLimits(10, 1000, limit, 100, 100, 1000, 0xffff_ffff, evaluation));
        assert.equal(result.kind(), limit === 9 ? Accepted : Limited, String(limit));
        if (limit < 9) assert.throws(() => result.program());
    }
});

test("new consumes a class value, not a type alias or an implicit function call", () => {
    const text = "class Point {} @reference class Link<T> {} " +
        "function point():Point {return new Point();}" +
        "function link<T>():Link<T> {return new Link<T>();}" +
        "function match():boolean {return new Link<Point>() !== new Link<Point>();}" + good;
    const program = check(text).program();
    const { use, children, item } = observe(program);
    for (const index of [2, 3]) {
        const declaration = use(item(index));
        const origin = use(item(index - 2)).declaration();
        const body = children(item(index)).at(children(item(index)).count() - 1);
        const construction = use(children(children(body).at(0)).at(0));
        assert.equal(construction.kind(), "Construct");
        assert.equal(construction.declaration().same(origin), true);
        assert.equal(construction.type().same(program.type(declaration.callableType()).value().resultType()), true);
        assert.equal(construction.argumentCount(), 0);
        assert.throws(() => construction.argumentAt(0), RangeError);
        assert.throws(() => construction.callableType());
        assert.throws(() => construction.entry());
        const target = use(construction.callee());
        assert.equal(target.kind(), "ConstructorTarget");
        const name = use(children(target.node()).at(0));
        assert.equal(name.kind(), "ConstructorName");
        assert.equal(name.type().same(construction.type()), true);
        assert.equal(name.declaration().same(origin), true);
        if (index === 3) {
            const actual = use(children(target.node()).at(1));
            assert.equal(actual.kind(), "TypeName");
            assert.equal(actual.declaration().same(declaration.declaration()), true);
            assert.equal(actual.type().same(program.type(construction.type()).value().typeArgument(0)), true);
        }
    }
    assert.equal(program.entries().count(), 3);
});

test("renaming preserves the original constructor; an erased link or local shadow cannot authorize new", () => {
    const peer = new SourceInput(new ModuleKey("app", "module"), "module.ts", "module.ts",
        new TextEncoder().encode("export class Pair<T,U> {}"));
    const run = (edge: string, parameters: string) => checkSource(new SourceProject(ProjectRoot.application(root()),
        [peer, source('import ' + edge + '{ Pair as P } from "./module.js";function create(' + parameters +
            '): P<boolean,string> {return new P<boolean,string>();}' + good)], [], generous));
    const program = run("", "").program();
    const { children, use, item } = observe(program);
    const link = program.link(children(item(0)).at(0)).value();
    const entry = program.entry(program.entries().at(0)).value();
    const operation = use(children(children(entry.body()).at(0)).at(0));
    assert.equal(operation.declaration().same(link.valueAt(0)), true);
    assert.equal(operation.type().same(entry.resultType()), true);
    assert.equal(run("type ", "").diagnostics().at(0).code(), "LINK06");
    const conflict = run("", "P:boolean").diagnostics().at(0);
    assert.equal(conflict.code(), "CALL05");
    assert.equal(conflict.related().count(), 1);
});

test("construction rejects missing identities, crossed types, malformed targets and wrong arities", () => {
    const cases: [string, string][] = [
        ["function f():void { new Unknown(); }", "BIND04"],
        ["function f():void {new f();}", "CALL05"],
        ["type Alias = Point; function f():void {new Alias();}", "BIND04"],
        ["function f():void { new int32(); }", "CALL05"],
        ["function f():void {new Pair<string,Missing>();}", "BIND02"],
        ["function f():void {new Pair<string>();}", "SIG03"],
        ["function f():void {new Point(42);}", "CALL02"],
        ["function f():Pair<string,boolean> {return new Pair<boolean,string>();}", "BODY02"],
        ["function f():void {new Point;}", "SYN03"],
        ["function f():void {new Point<>();}", "SYN03"],
        ["function f():void {new Pair<string,boolean();}", "SYN03"],
    ];
    for (const [body, expected] of cases) {
        const outcome = check("class Point {} class Pair<T,U> {} " + body + good);
        assert.equal(outcome.kind(), Rejected, body);
        assert.equal(outcome.diagnostics().at(0).code(), expected, body);
    }
});

test("constructor syntax, annotation and runtime operands have separate budget fronts", () => {
    const text = "class Box<T> {} export function main():void {new Box<(value:boolean)=>string>();}";
    const limited = (nodes: number, depth: number, work: number) =>
        check(text, new ProjectLimits(1, text.length, nodes, 0, depth, work, 0xffff_ffff, evaluation));
    const program = check(text).program();
    const count = program.source(program.root().module()).value().nodes().count();
    assert.equal(count, 19);
    for (let nodes = 0; nodes < count; nodes += 1) assert.equal(limited(nodes, 3, 1000).limit().dimension(), "nodes");
    const issue = limited(count, 2, 1000).limit();
    assert.equal(issue.dimension(), "depth");
    assert.equal(issue.site().span()?.start(), text.indexOf("(value"));
    const bound = count * 4 + 2;
    assert.equal(limited(count, 3, bound).kind(), Accepted);
    for (let work = 0; work < bound; work += 1) assert.equal(limited(count, 3, work).limit().dimension(), "work");
});
