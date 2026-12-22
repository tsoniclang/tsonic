import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

function exits(text: string) {
    const program = check(text + good).program();
    const reader = observe(program);
    const entry = program.entry(reader.use(reader.item(0)).entry()).value();
    const list = program.exits(entry.scope(), entry.context()).value();
    const source = (position: number) => {
        const exit = list.at(position);
        assert.equal(exit.block().same(entry.body()), true);
        assert.equal(exit.scope().same(entry.scope()), true);
        assert.equal(exit.context().same(entry.context()), true);
        return exit.source();
    };
    return { ...reader, list, source, body: entry.body() };
}

function refused(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), code, text);
    assert.throws(() => result.program());
    return issue;
}

const pick = (body: string) => "function choose(first:boolean,second:boolean):int32{let item:int32;" + body + "return item;}";

test("a dangling else belongs to the nearest unmatched selection and each return keeps its own source", () => {
    const text = "function f(left:boolean,right:boolean):string{" +
        "if(left) if(right) return 'a'; else return 'b'; else {return 'c';} return 'dead';}";
    const { body, child, use, list, source } = exits(text);
    const outer = child(body, 0);
    const inner = child(outer, 1);
    assert.equal(use(outer).kind(), "Branch");
    assert.equal(use(outer).branchOutcome(), "Either");
    assert.equal(use(inner).branchOutcome(), "Either");
    assert.equal(use(child(inner, 0)).parameterPosition(), 1);
    assert.equal(list.count(), 3);
    for (let index = 0; index < list.count(); index += 1) assert.equal(list.at(index).kind(), "Return");
    assert.equal(source(0).same(child(inner, 1)), true);
    assert.equal(source(1).same(child(inner, 2)), true);
    assert.equal(source(2).same(child(child(outer, 2), 0)), true);
    assert.equal(use(child(body, 1)).kind(), "Return");
    assert.throws(() => list.at(3), RangeError);
    assert.throws(() => use(source(0)).branchOutcome());
});

test("initialization intersects only continuing paths; the false edge starts from the original state", () => {
    const selected = exits(pick("if(first)item=1;else item=2;"));
    const branch = selected.child(selected.body, 1);
    for (const edge of [1, 2]) {
        assert.equal(selected.use(selected.child(selected.child(branch, edge), 0)).kind(), "InitializeLocal");
    }
    assert.equal(selected.list.count(), 1);
    assert.equal(selected.source(0).same(selected.child(selected.body, 2)), true);
    for (const body of [
        "if(first)return 3;else item=1;",
        "if(first)item=1;else return 3;",
        "if(first){if(second)item=1;else return 4;}else item=2;",
        "if(first){if(second)item=1;item=2;}else item=3;",
        "if(first){let item:int32=1;return item;} item=2;",
    ]) assert.equal(check(pick(body) + good).kind(), Accepted, body);
    for (const body of [
        "if(first)item=1;",
        "if(first)item=1;else item=item+2;",
        "if(first){}else item=1;",
        "if(first){if(second)item=2;}else item=1;",
        "if(first){let item:int32=1;}else item=2;",
        "if(first)item=1;item+=1;",
    ]) refused(pick(body), "LOCAL01");
});

test("conditional installation, replacement and initialization remain distinct on the same binding", () => {
    const { use, body, child } = exits(pick("if(first)item=2;item=3;item=4;"));
    const first = use(child(child(child(body, 1), 1), 0));
    const partial = use(child(child(body, 2), 0));
    const last = use(child(child(body, 3), 0));
    assert.deepEqual([first.kind(), partial.kind(), last.kind()], ["InitializeLocal", "ConditionalLocalWrite", "ReplaceLocal"]);
    for (const assignment of [first, partial, last]) assert.equal(assignment.local().same(child(body, 0)), true);
});

test("known scalar outcomes select an edge without erasing the condition or skipping checks", () => {
    for (const flag of [true, false]) {
        const text = "function choose():string{const flag=" + flag + ";if(!flag) return 'off';else return 'on';}";
        const { body, list, source, use, child } = exits(text);
        const branch = child(body, 1);
        assert.equal(use(branch).branchOutcome(), flag ? "Else" : "Then");
        assert.equal(list.count(), 1);
        assert.equal(source(0).same(child(branch, flag ? 2 : 1)), true);
        assert.equal(use(child(branch, 0)).kind(), "Not");
        refused(text.replace(flag ? "'off'" : "'on'", "unknownValue"), "BIND04");
    }
    assert.equal(check(pick("if(1===1)item=1;") + good).kind(), Accepted);
    refused(pick("if(false)item=1;"), "LOCAL01");
    refused("function f():void{if('no')return;}", "BODY03");
    refused("function f():void{if(0)return;}", "BODY03");
    refused("function f():void{if(true)let n=1;}", "SYN03");
    refused("function f():void{if(true){return;}else const n=2;}", "SYN03");
    refused("function f():void{if(true {return;}}", "SYN03");
    refused("function f():void{if(true)}", "SYN03");
});

test("multiple abrupt exits can coexist with one ordinary end; never conditions open neither arm", () => {
    const bottom = "function stop():never{return stop();}";
    const text = "function f(left:boolean,right:boolean):void{if(left)return;if(right)stop();}";
    const { body, child, list, source } = exits(text + bottom);
    assert.equal(list.count(), 3);
    assert.deepEqual([list.at(0).kind(), list.at(1).kind(), list.at(2).kind()], ["Return", "NoReturn", "Normal"]);
    assert.equal(source(0).same(child(child(body, 0), 1)), true);
    assert.equal(source(1).same(child(child(body, 1), 1)), true);
    assert.equal(source(2).same(body), true);
    const none = exits("function f():string{if(stop())return 'a';else return 'b';}" + bottom);
    assert.equal(none.list.count(), 1);
    assert.equal(none.list.at(0).kind(), "NoReturn");
    assert.equal(none.use(none.source(0)).branchOutcome(), "Neither");
    refused("function f(flag:boolean):string{if(flag)return 'ok';}", "BODY01");
    assert.equal(check("function f(flag:boolean):string{if(flag)return 'ok';else stop();}" + bottom + good).kind(), Accepted);
});

test("constructor field order, read permission and readonly uniqueness follow the actual branch", () => {
    const make = (body: string, modifier = "readonly ") => "class Box{" + modifier + "data:int32;constructor(flag:boolean){" +
        body + "}read():int32{return this.data;}}";
    for (const body of [
        "if(flag)this.data=1;else this.data=2;this.read();",
        "if(flag){this.data=1;this.read();return;}this.data=2;",
        "if(flag){this.data=1;}else{this.data=2;return;}this.read();",
    ]) assert.equal(check(make(body) + good).kind(), Accepted, body);
    refused(make("if(flag)this.data=1;"), "FIELD01");
    refused(make("if(flag)return;this.data=2;"), "FIELD01");
    for (const [body, code] of [
        ["if(flag)this.data=1;this.data=2;", "FIELD06"],
        ["if(flag)this.data=1;else this.data=this.data;", "FIELD05"],
    ] as const) {
        const result = check(make(body) + good);
        assert.equal(result.kind(), Rejected);
        const errors = result.diagnostics();
        assert.equal(errors.count(), 2);
        assert.deepEqual([errors.at(0).code(), errors.at(1).code()], ["FIELD01", code]);
        assert.equal(errors.at(1).related().at(0).span().start(), make(body).indexOf("data:int32"));
    }
    refused(make("if(flag){this.data=1;this.read();}else{this.read();this.data=2;}"), "FIELD03");
    const program = check(make("if(flag)this.data=1;this.data=2;this.read();", "") + good).program();
    const { use, child, item } = observe(program);
    const constructor = program.entry(use(child(item(0), 2)).entry()).value();
    const write = use(child(child(constructor.body(), 1), 0));
    assert.equal(write.kind(), "ConditionalFieldWrite");
    assert.equal(write.declaration().same(use(child(item(0), 1)).declaration()), true);
});

test("an exclusive test call and branches share the same order and exact access rules", () => {
    const decide = "function decide(left:mut<int32>,right:int32):boolean{left=right;return true;}";
    const input = "function f(x:mut<int32>,y:int32):int32{if(decide(x,y))return x;else return y;}";
    const result = exits(input + decide);
    assert.equal(result.list.count(), 2);
    assert.equal(result.use(result.child(result.body, 0)).branchOutcome(), "Either");
    refused(input.replace("decide(x,y)", "decide(x,x)") + decide, "ACCESS03");
});

test("a deep chain of selections uses source depth, not native recursion or quadratic snapshots", () => {
    const depth = 5000;
    const text = "function f(flag:boolean):int32{let x:int32;" + "if(flag)".repeat(depth) + "x=1;x=2;return x;}" + good;
    const run = (nesting: number) => check(text, new ProjectLimits(1, text.length, depth * 4, 10, nesting, depth * 18, 0xffff_ffff, evaluation));
    assert.equal(run(depth).kind(), Accepted);
    const refused = run(depth - 1);
    assert.equal(refused.kind(), Limited);
    assert.equal(refused.limit().dimension(), "depth");
    assert.equal(refused.limit().site().span()?.start(), text.lastIndexOf("if("));
});

test("all lower work cuts and the final publication boundary preserve original outcomes", () => {
    const input = pick("if(first)item=1;else{if(second)item=2;else return 3;}") + good;
    const sites = new Set<number>();
    let accepted = false;
    for (let work = 0; work < 1000; work += 1) {
        const outcome = check(input, new ProjectLimits(1, input.length, 200, 10, 50, work, 0xffff_ffff, evaluation));
        if (outcome.kind() === Accepted) {
            accepted = true;
            break;
        }
        assert.equal(outcome.kind(), Limited);
        assert.throws(() => outcome.program());
        const site = outcome.limit().site();
        if (site.operation() === "flow") sites.add(site.span()?.start() ?? -1);
    }
    assert.equal(accepted, true);
    assert.deepEqual([...sites].sort((left, right) => left - right), [input.indexOf("if("), input.lastIndexOf("if(")]);
});
