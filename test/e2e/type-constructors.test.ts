import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const twice = "type Twice<F extends typefn<1>, T> = F<F<T>>;";
const families = "class Box<T>{} class Pair<A,B>{} type WithText<T> = Pair<string,T>;";
const identity = "type Id<T> = T;";

function reject(text: string, code: string) {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    const diagnostic = outcome.diagnostics().at(0);
    assert.equal(diagnostic.code(), code, text);
    assert.throws(() => outcome.program());
    return diagnostic;
}

test("C01: apply the actual unary constructor twice without a runtime token", () => {
    const program = check("type Answer=Twice<Box,int32>;type Named=Twice<WithText,int32>;" +
        twice + families + good).program();
    const { item, use, child } = observe(program);
    assert.equal(program.entries().count(), 1);
    const result = program.type(use(item(0)).type()).value();
    const nested = program.type(result.typeArgument(0)).value();
    const box = use(item(3)).declaration();
    assert.equal(result.nominalDeclaration().same(box), true);
    assert.equal(nested.nominalDeclaration().same(box), true);
    assert.equal(program.type(nested.typeArgument(0)).value().kind(), "Int32");
    const named = program.type(use(item(1)).type()).value();
    const pair = use(item(4)).declaration();
    assert.equal(named.nominalDeclaration().same(pair), true);
    const inner = program.type(named.typeArgument(1)).value();
    assert.equal(inner.nominalDeclaration().same(pair), true);
    assert.equal(inner.typeArgument(0).same(named.typeArgument(0)), true);
    assert.equal(program.type(inner.typeArgument(0)).value().kind(), "String");
    assert.equal(inner.typeArgument(1).same(nested.typeArgument(0)), true);
    const constructor = use(child(child(item(1), 1), 1));
    const actual = program.type(constructor.type()).value();
    assert.equal(actual.kind(), "TypeConstructor");
    assert.equal(actual.constructorArity(), 1);
    assert.equal(actual.constructorDeclaration().same(use(item(5)).declaration()), true);
    assert.equal(actual.constructorDeclaration().same(pair), false);
    assert.throws(() => actual.nominalDeclaration());
    assert.throws(() => constructor.entry());
    const template = program.type(use(item(2)).type()).value();
    const parameter = child(child(item(2), 1), 0);
    assert.equal(template.kind(), "Application");
    assert.equal(template.applicationHead().same(use(parameter).type()), true);
    assert.equal(program.type(template.applicationHead()).value().constructorArity(), 1);
    const nestedTemplate = program.type(template.typeArgument(0)).value();
    assert.equal(nestedTemplate.applicationHead().same(template.applicationHead()), true);
    assert.equal(program.type(nestedTemplate.typeArgument(0)).value().variablePosition(), 1);
    const bound = child(parameter, 1);
    assert.equal(use(bound).kind(), "ConstructorBound");
    const core = use(child(bound, 0)).core();
    assert.ok(core);
    assert.equal(program.core(core).value().name(), "typefn");
    assert.equal(use(child(bound, 1)).kind(), "ArityLiteral");
});

test("partial aliases keep identity, rebuild callable modes, and substitute forwarded open heads hygienically", () => {
    const text = "type Lift<H extends typefn<1>,T>=Twice<H,T>;" + twice +
        "type Link<T>=(slot:mut<T>)=>T;type Identity<T>=T;" + identity +
        "type A=Lift<Link,uint32>;type B=Lift<Id,boolean>;type C=Lift<Identity,boolean>;" +
        "type Ignore<U>=string; type D=Lift<Ignore,boolean>;";
    const program = check(text + good).program();
    const { item, use, child } = observe(program);
    const open = program.type(use(item(0)).type()).value();
    const variable = program.type(open.applicationHead()).value();
    assert.equal(variable.variableOwner().same(use(item(0)).declaration()), true);
    const outer = program.type(use(item(5)).type()).value();
    assert.equal(outer.parameterAccess(0), "MutArgument");
    assert.equal(outer.parameterType(0).same(outer.resultType()), true);
    const inner = program.type(outer.resultType()).value();
    assert.equal(inner.parameterAccess(0), "MutArgument");
    assert.equal(program.type(inner.resultType()).value().kind(), "UInt32");
    assert.equal(use(item(6)).type().same(use(item(7)).type()), true);
    const concrete = (index: number) => use(child(child(item(index), 1), 1)).type();
    assert.equal(concrete(6).same(concrete(7)), false);
    assert.equal(program.type(use(item(9)).type()).value().kind(), "String");
});

test("constructor arity is explicit, positive, core-qualified and never inferred from equal results", () => {
    const code = twice + families;
    const wrong = code + "type Bad=Twice<Pair,int32>;";
    const mismatch = reject(wrong, "KIND02");
    assert.equal(mismatch.span().start(), wrong.lastIndexOf("Pair"));
    assert.equal(mismatch.related().at(0).span().start(), wrong.indexOf("F extends"));
    assert.equal(mismatch.expected(), 1);
    assert.equal(mismatch.actual(), 2);
    for (const argument of ["int32", "string", "Box<int32>", "Pair<int32,int32>", "Twice", "WithText<string>"]) {
        reject(code + "type Bad=Twice<" + argument + ",int32>;", "KIND02");
    }
    reject(code + "type No<T>=void;type Bad=Twice<No,int32>;", "KIND02");
    for (const bound of ["typefn<0>", "typefn<4294967296>", "typefn<string>", "typefn<1,1>", "typefn"]) {
        reject("type Bad<F extends " + bound + ">=boolean;", "KIND01");
    }
    reject("type Use<F extends typefn<1>>=F;", "SIG03");
    reject("type Use<F extends typefn<2>,T>=F<T>;", "SIG03");
    reject("type Use<F extends typefn<1>>=F<void>;", "SIG01");
    reject("type Use<F extends typefn<1>>=F<F>;", "SIG03");
    reject("type A<T>=Twice<A,T>;" + twice, "BIND03");
    const renamed = 'import type {typefn as Constructor} from "tsonic/core";' +
        twice.replace("typefn<1>", "Constructor<0x1>") + identity + "type Ok=Twice<Id,boolean>;" + good;
    const checked = checkSource(new SourceProject(ProjectRoot.application(root()), [source(renamed)], [], generous, false));
    assert.equal(checked.kind(), Accepted);
});

test("method requirements distinguish constructor arities and accept consistent binder renaming", () => {
    const contract = "interface Mapper { map<F extends typefn<1>,T>(v:F<T>):void; }";
    const present = "class A implements Mapper{map<G extends typefn<1>,U>(x:G<U>):void{}}";
    assert.equal(check(contract + present + good).kind(), Accepted);
    reject(contract + present.replace("typefn<1>", "typefn<2>").replace("G<U>", "G<U,U>"), "IMPL02");
    const first = "function test<F extends typefn<1>>(x:F<string>):void{}";
    reject(first + first.replaceAll("F", "H"), "BIND01");
    const binary = "type Apply<F extends typefn<2>,T,U>=F<U,T>;";
    const program = check(families + binary + "type Out=Apply<Pair,int32,boolean>;" + good).program();
    const { item, use } = observe(program);
    const result = program.type(use(item(4)).type()).value();
    assert.equal(program.type(result.typeArgument(0)).value().kind(), "Boolean");
    assert.equal(program.type(result.typeArgument(1)).value().kind(), "Int32");
});

test("finite containment follows actual constructors, including a use first introduced by new", () => {
    const header = identity + "type Ignore<T>=int32; @reference class Ref<T>{}";
    const holder = "class Hold<F extends typefn<1>,T>{v:F<T>|null;constructor(){this.v=null;}}";
    const self = "class Self<F extends typefn<1>>{data:F<Self<F>>|null;constructor(){this.data=null;}}";
    for (const template of [
        holder + "class Loop{part:Hold<Id,Loop>|null;constructor(){this.part=null;}}",
        self + "type Problem=Self<Id>;",
        self + "function run():void{new Self<Id>();}",
        self + "type Inner=Self<Ref>;type Outer=Self<Id>;",
    ]) {
        reject(header + template, "SIG06");
        for (const argument of ["Ignore", "Ref"]) {
            const result = check(header + template.replace("<Id", "<" + argument) + good);
            assert.equal(result.kind(), Accepted, template);
        }
    }
    const holderUse = "export function main():void{let item=new Hold<Id,int32>();item.v=42;}";
    const program = check(header + holder + holderUse).program();
    const { child, use } = observe(program);
    const block = program.entry(program.root().entry()).value().body();
    const field = use(child(child(child(block, 1), 0), 0));
    assert.equal(program.type(field.type()).value().kind(), "Union");
});

test("kind, projection and normalization work share the original stopping account", () => {
    const text = twice + "type Nullable<T>=T|null;type Answer=Twice<Nullable,string>;" + good;
    const sites = new Set<string>();
    let accepted = false;
    for (let cap = 0; cap < 700; cap += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 100, 6, 16, cap, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            accepted = true;
            break;
        }
        assert.equal(result.kind(), Limited);
        sites.add(result.limit().site().operation());
        assert.throws(() => result.program());
    }
    assert.equal(accepted, true);
    for (const step of ["literal", "substitution", "alternatives", "publication"]) assert.equal(sites.has(step), true, step);
});

test("a deep constructor application shares each duplicated subtree without recursion or path expansion", () => {
    const depth = 9000;
    const text = "class Pair<A,B>{}type Dup<T>=Pair<T,T>;type Apply<H extends typefn<1>,T>=" +
        "H<".repeat(depth) + "T" + ">".repeat(depth) + ";type Result=Apply<Dup,int32>;" + good;
    const program = check(text, new ProjectLimits(1, text.length, 25000, 5, depth, 500000, 0xffff_ffff, evaluation)).program();
    const { item, use } = observe(program);
    let current = program.type(use(item(3)).type()).value();
    for (let index = 0; index < depth; index += 1) {
        assert.equal(current.typeArgument(0).same(current.typeArgument(1)), true);
        current = program.type(current.typeArgument(0)).value();
    }
    assert.equal(current.kind(), "Int32");
});

test("concrete storage work discovered after construction must close even at a limit", () => {
    const text = "type Ignore<T>=string;class Item<F extends typefn<1>>{" +
        "slot:F<Item<F>>|null;constructor(){this.slot=null;}}" +
        "export function main():void{new Item<Ignore>();}";
    let accepted = false;
    let specialized = false;
    for (let work = 0; work < 850; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 125, 10, 10, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            accepted = true;
            break;
        }
        assert.equal(result.kind(), Limited);
        const site = result.limit().site();
        if (site.operation() === "storage" && site.span()?.start() === text.indexOf("class")) specialized = true;
        assert.throws(() => result.program());
    }
    assert.equal(accepted && specialized, true);
});
