import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const pair = "class Pair<A,B>{} ";
const first = "Pair<int32,string>";
const second = "Pair<int32,boolean>";
const third = "Pair<int64,boolean>";
const input = first + "|" + second + "|" + third;

function select(pattern: string, subject = input, declarations = pair) {
    const text = declarations + "function label(value:" + subject + "):boolean{return is<" + pattern + ">(value);}" + good;
    const outcome = check(text);
    assert.equal(outcome.kind(), Accepted, text);
    const program = outcome.program();
    const { child, use, item, unit } = observe(program);
    const target = item(unit.node(unit.root()).value().children().count() - 2);
    const body = program.entry(use(target).entry()).value().body();
    const call = child(child(body, 0), 0);
    const action = use(call);
    const matched = program.type(action.matchedType()).value();
    const remaining = program.type(action.remainingType()).value();
    return { program, use, child, call, action, matched, remaining };
}

function reject(text: string, code: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code, text);
    assert.throws(() => outcome.program());
}

test("the selected pattern has a typed wildcard, never a binding, payload, or runtime argument", () => {
    const { program, use, child, call, action, matched, remaining } = select("Pair<int32,_>");
    const pattern = program.type(action.patternType()).value();
    const wildcard = use(child(child(child(call, 1), 0), 2));
    assert.equal(pattern.typeArgument(1).same(wildcard.type()), true);
    assert.equal(program.type(wildcard.type()).value().kind(), "Wildcard");
    assert.equal(wildcard.core(), null);
    assert.throws(() => wildcard.declaration());
    assert.equal(action.argumentCount(), 1);
    assert.equal(action.argumentAt(0).same(child(call, 2)), true);
    assert.equal(matched.alternativeCount(), 2);
    const actual = new Set<string>();
    for (const index of [0, 1]) {
        const arm = program.type(matched.alternative(index)).value();
        assert.equal(arm.typeArgument(0).same(pattern.typeArgument(0)), true);
        actual.add(program.type(arm.typeArgument(1)).value().kind());
    }
    assert.deepEqual(actual, new Set(["Boolean", "String"]));
    assert.equal(program.type(remaining.typeArgument(0)).value().kind(), "Int64");
    assert.equal(program.type(remaining.typeArgument(1)).value().kind(), "Boolean");
    assert.equal(use(action.callee()).patternType().same(action.patternType()), true);
});

test("overlapping nested patterns match declaration identity once and never distribute an argument union", () => {
    const declarations = pair + "class Other<A,B>{}type AnyLeft<T>=Pair<T,boolean>;";
    const subject = "Pair<Pair<int32,string>,boolean>|Pair<Pair<int32|boolean,string>,boolean>|Other<Pair<int32,string>,boolean>";
    const nested = select("AnyLeft<Pair<int32,_>>", subject, declarations);
    assert.equal(nested.matched.kind(), "Nominal");
    assert.equal(nested.remaining.alternativeCount(), 2);
    const overlap = select("AnyLeft<Pair<int32,_>>|Pair<_,boolean>|Pair<Pair<_,_>,_>", subject, declarations);
    assert.equal(overlap.matched.alternativeCount(), 2);
    assert.equal(overlap.remaining.kind(), "Nominal");
    const pattern = overlap.program.type(overlap.action.patternType()).value();
    const firstHead = overlap.program.type(pattern.alternative(0)).value().nominalDeclaration();
    assert.equal(overlap.remaining.nominalDeclaration().same(firstHead), false);
    const unionArgument = select("Pair<int32|string,_>");
    assert.equal(unionArgument.matched.kind(), "Never");
    assert.equal(unionArgument.remaining.alternativeCount(), 3);
});

test("the original pattern changes the next read, including inside an open template", () => {
    const text = pair + "function label(value:" + input + "):int32{" +
        "if(is<Pair<int32,string>>(value))return 1;if(is<Pair<int32,_>>(value))return 2;return 3;}";
    const program = check(text + good).program();
    const { item, use, child } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const initial = use(child(child(body, 0), 0));
    const next = use(child(child(body, 1), 0));
    assert.equal(use(next.argumentAt(0)).type().same(initial.remainingType()), true);
    assert.equal(program.type(next.matchedType()).value().kind(), "Nominal");
    const result = program.type(next.remainingType()).value();
    assert.equal(program.type(result.typeArgument(0)).value().kind(), "Int64");
    const template = pair + "function f<T>(x:Pair<T,boolean>):void{if(is<Pair<_,boolean>>(x))return;}";
    const reader = observe(check(template + good).program());
    assert.equal(reader.use(reader.child(reader.child(reader.item(1), 4), 0)).branchOutcome(), "Then");
});

test("recognition follows the resolved operation through an import, grouping and lexical shadowing", () => {
    const text = 'import {is as match} from "tsonic/core"; ' + pair +
        "type _=string;function check(value:Pair<boolean,string>):boolean{return (match)<Pair<_,_>>(value);}" +
        "function ordinary(value:_):string{return value;}" + good;
    const program = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [], generous, false)).program();
    const { item, child, use } = observe(program);
    const site = child(child(program.entry(use(item(3)).entry()).value().body(), 0), 0);
    assert.equal(program.type(use(site).remainingType()).value().kind(), "Never");
    assert.equal(program.type(use(item(2)).type()).value().kind(), "String");
    for (const definition of [
        "function bad():void{const is=main;is<Pair<_,string>>();}",
        "function is():void{}function bad():void{is<Pair<_,string>>();}",
        "function bad(is:()=>void):void{is<Pair<_,string>>();}",
    ]) {
        const result = check(pair + definition + good);
        assert.equal(result.kind(), Rejected, definition);
        const diagnostics = result.diagnostics();
        assert.equal(diagnostics.count(), 2);
        assert.equal(diagnostics.at(0).code(), "SIG03");
        assert.equal(diagnostics.at(1).code(), "BIND02");
    }
    reject(pair + "type Bad=Pair<_,string>;", "BIND02");
});

test("a wildcard occupies one argument of a resolved nominal application, not a constructor invocation or a callable", () => {
    const declarations = pair + "type Id<T>=T;type Callback<T>=(x:T)=>boolean;type Apply<F extends typefn<1>>=F<boolean>;";
    for (const pattern of ["_", "_|boolean", "Pair<_<string>,_>", "Pair<_,_|boolean>", "Callback<_>", "Id<_>", "Apply<_>", "Pair<Callback<_>,_>"]) {
        reject(declarations + "function bad():void{is<" + pattern + ">(true);}", "SIG10");
    }
    const higher = select("Map<_>", "Map<Wrap>", "class Map<F extends typefn<1>>{}class Wrap<T>{}");
    assert.equal(higher.remaining.kind(), "Never");
    reject(pair + "function bad():void{is<Pair<_>>(true);}", "SIG03");
});

test("shared nested patterns traverse unique type pairs, not expanded alias trees", () => {
    const declarations = [pair, "type Chain0<T>=Pair<T,T>;"];
    for (let index = 1; index <= 35; index += 1) {
        const prior = "Chain" + (index - 1) + "<T>";
        declarations.push("type Chain" + index + "<T>=Pair<" + prior + "," + prior + ">;");
    }
    const sourceText = declarations.join("") +
        "function valid(x:Chain35<int32>):boolean{return is<Chain35<_>>(x);}" + good;
    const outcome = check(sourceText, new ProjectLimits(1, sourceText.length, 2000, 10, 100, 50000, 0xffff_ffff, evaluation));
    assert.equal(outcome.kind(), Accepted);
});

test("all work prefixes through a wildcard alias and overlapping patterns withhold the program", () => {
    const text = pair + "type Wrap<T>=Pair<T,T>;function test(value:Wrap<int32>|boolean):boolean{" +
        "return is<Wrap<_>|Pair<_,int32>>(value);}" + good;
    const steps = new Set<string>();
    for (let work = 0; work <= 3000; work += 1) {
        const outcome = check(text, new ProjectLimits(1, text.length, 300, 10, 100, work, 0xffff_ffff, evaluation));
        if (outcome.kind() === Accepted) {
            for (const step of ["relation", "substitution", "publication"]) assert.equal(steps.has(step), true, step);
            return;
        }
        assert.equal(outcome.kind(), Limited);
        steps.add(outcome.limit().site().operation());
        assert.throws(() => outcome.program());
    }
    assert.fail("missing successful check");
});
