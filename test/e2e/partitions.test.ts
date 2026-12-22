import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

function inspect(text: string, position = 0) {
    const program = check(text + good).program();
    const reader = observe(program);
    const entry = program.entry(reader.use(reader.item(position)).entry()).value();
    return { ...reader, program, entry, body: entry.body() };
}

function refuse(text: string, expected: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), expected, text);
    assert.throws(() => outcome.program());
}

test("root alternatives partition by identity after normalization, not numeric similarity", () => {
    const text = `type Either = int32|boolean|int32;
        function classify(x:int32|boolean|float64):float64{
            if(is<boolean|Either>(x)) return 0;
            return x;
        }`;
    const { child, use, body, program, entry } = inspect(text, 1);
    const branch = child(body, 0);
    const predicate = use(child(branch, 0));
    assert.equal(use(branch).branchOutcome(), "Either");
    assert.equal(predicate.patternType().same(predicate.matchedType()), true);
    assert.equal(program.type(predicate.matchedType()).value().alternativeCount(), 2);
    assert.equal(program.type(predicate.remainingType()).value().kind(), "Float64");
    const returned = use(child(child(body, 1), 0));
    assert.equal(returned.kind(), "ParameterCopy");
    assert.equal(returned.type().same(predicate.remainingType()), true);
    assert.equal(returned.storageType().same(program.type(entry.callableType()).value().parameterType(0)), true);
    assert.equal(program.type(returned.storageType()).value().alternativeCount(), 3);
    assert.throws(() => predicate.storageType());
    assert.throws(() => returned.matchedType());
    assert.throws(() => predicate.argumentPlace(0));
    refuse(text.replace("boolean|Either", "boolean"), "BODY02");
});

test("a nominal argument union is not distributed and a redundant discriminator keeps its one source call", () => {
    const text = `class Box<T>{}
        function make():Box<int32>{return new Box<int32>();}
        function choose():boolean{if(is<Box<int32|string>>(make()))return false;else return true;}`;
    const { child, use, item, body, program } = inspect(text, 2);
    const branch = child(body, 0);
    const predicate = use(child(branch, 0));
    assert.equal(use(branch).branchOutcome(), "Else");
    assert.equal(program.type(predicate.matchedType()).value().kind(), "Never");
    const invoked = use(predicate.argumentAt(0));
    assert.equal(invoked.type().same(predicate.remainingType()), true);
    assert.equal(invoked.entry().same(use(item(1)).entry()), true);
    const same = inspect(text.replace("int32|string", "int32"), 2);
    assert.equal(same.use(same.child(same.body, 0)).branchOutcome(), "Then");
    assert.equal(check("function certain(x:int32):boolean{if(is<int32>(x))return true;}" + good).kind(), Accepted);
    refuse("function next():int32|null{return 1;}function f():int32{if(next()!==null)return next();return 0;}", "BODY02");
});

test("a template retains possible overlap and removes only arms certainly matched", () => {
    const text = "function project<T>(value:T|int32):int32{if(is<T>(value))return 0;return value;}";
    const program = check(text + good).program();
    const { child, item, use } = observe(program);
    const body = child(item(0), 4);
    const selected = use(child(child(body, 0), 0));
    assert.equal(use(child(body, 0)).branchOutcome(), "Either");
    assert.equal(selected.patternType().same(selected.matchedType()), true);
    assert.equal(program.type(selected.remainingType()).value().kind(), "Int32");
    assert.equal(use(child(child(body, 1), 0)).type().same(selected.remainingType()), true);
    refuse(text.replace("is<T>", "is<string>"), "BODY04");
    const generic = "class Box<T>{} function test<T>(x:Box<T>):void{if(is<Box<int32>>(x))return;}";
    const inspected = observe(check(generic + good).program());
    const nested = inspected.child(inspected.item(1), 4);
    assert.equal(inspected.use(inspected.child(nested, 0)).branchOutcome(), "Either");
});

test("null, undefined and negation establish both edges by binding, even across shadowing and joins", () => {
    for (const test of ["value===null", "undefined===value", "!((value!==undefined))"]) {
        const source = "function get(value:int32|undefined|null):int32{if(" + test + ")return 0;return value;}";
        const { child, use, body, program } = inspect(source);
        assert.equal(program.type(use(child(child(body, 1), 0)).type()).value().kind(), "Int32");
    }
    const source = `function get(input:int32|null,flag:boolean):int32{
        let value=input;
        if(value===null)return 0;
        {const value=true; if(value){}}
        if(flag){value=null;return 0;}
        return value;
    }`;
    const { child, use, body, program } = inspect(source);
    const read = use(child(child(body, 4), 0));
    assert.equal(read.local().same(child(body, 0)), true);
    assert.equal(program.type(read.type()).value().kind(), "Int32");
    assert.equal(program.type(read.storageType()).value().kind(), "Union");
    refuse(source.replace("value=null;return 0;", "value=null;"), "BODY02");
    refuse(source.replace("{const value=true; if(value){}}", "{const value:int32|null=null;return value;}"), "BODY02");
});

test("a normal join unions the remaining arms, not the whole declared universe", () => {
    const source = `function keep(x:int32|boolean|string, flag:boolean):int32|boolean{
        if(flag){if(!is<int32>(x))return false;}
        else {if(!is<boolean>(x)) return false;}
        return x;
    }`;
    const { entry, use, body, child } = inspect(source);
    const read = use(child(child(body, 1), 0));
    assert.equal(read.type().same(entry.resultType()), true);
    refuse(source.replace("!is<boolean>(x)", "is<boolean>(x)"), "BODY02");
});

const edit = `function increment(x:mut<int32>):void{x+=1;}
    function reset(x:mut<int32|null>):void{x=null;}
    function update(x:mut<int32|null>):int32{
        if(x!==null){increment((x));reset(x);return 0;}
        return 1;
    }`;

test("exclusive access distinguishes a case payload from the entire union, and replacement kills the fact", () => {
    const { child, body, use, program } = inspect(edit, 2);
    const arm = child(child(body, 0), 1);
    const payload = use(child(child(arm, 0), 0));
    const whole = use(child(child(arm, 1), 0));
    assert.equal(payload.argumentPlace(0), "Payload");
    assert.equal(whole.argumentPlace(0), "Whole");
    assert.throws(() => whole.argumentPlace(1));
    const argument = use(whole.argumentAt(0));
    assert.equal(program.type(argument.type()).value().kind(), "Int32");
    assert.equal(program.type(argument.storageType()).value().kind(), "Union");
    assert.equal(check(edit.replace("reset(x);return 0;", "return x;") + good).kind(), Accepted);
    refuse(edit.replace("reset(x);return 0;", "reset(x);return x;"), "BODY02");
    refuse(edit.replace("increment((x));reset(x);", "reset(x);increment(x);"), "CALL03");
    refuse(edit.replace("increment((x));reset(x);", "x=null;increment(x);"), "CALL03");
    refuse(edit.replaceAll("int32", "int32|string").replace("x+=1;", "x=1;"), "ACCESS02");
    refuse("function replace(x:mut<null>):void{}function f(x:mut<int32|null>):void{if(x===null)replace(x);}", "ACCESS02");
    refuse("function both(a:mut<int32>,b:mut<int32|null>):void{}" +
        "function f(x:mut<int32|null>):void{if(x!==null)both(x,x);}", "ACCESS03");
});

test("a second argument sees an earlier grant but a call on an unrelated place cannot invalidate a fact", () => {
    const prefix = "function reset(n:mut<int32|null>):boolean{n=null;return true;}function take(a:boolean,b:int32):void{}";
    const body = "function f(x:mut<int32|null>,y:mut<int32|null>):void{if(x!==null)take(reset(y),x);}";
    assert.equal(check(prefix + body + good).kind(), Accepted);
    refuse(prefix + body.replace("reset(y)", "reset(x)"), "CALL03");
});

test("a narrowed constant union is not a scalar constant owner even when its initializer was a scalar", () => {
    for (const expression of [
        "if (x+1===2) return;",
        "const copy=x; if(copy+1===2)return;",
        "1<<uint32(x);",
    ]) {
        const text = "function f():void{const x:int32|null=null;if(x!==null){" + expression + "}}";
        assert.equal(check(text + good).kind(), Accepted);
    }
    const update = "function f():void{const x:uint32|null=32;if(x!==null){1<<x;}}";
    assert.equal(check(update + good).kind(), Accepted);
    refuse(update.replace("uint32|null", "uint32"), "NUM04");
});

test("all cuts through a real partition, access and join withhold the entire program", () => {
    const text = edit + good;
    const steps = new Set<string>();
    let done = false;
    for (let work = 0; work <= 2000; work += 1) {
        const outcome = check(text, new ProjectLimits(1, text.length, 300, 10, 100, work, 0xffff_ffff, evaluation));
        if (outcome.kind() === Accepted) {
            done = true;
            break;
        }
        assert.equal(outcome.kind(), Limited);
        steps.add(outcome.limit().site().operation());
        assert.throws(() => outcome.program());
    }
    assert.equal(done, true);
    for (const step of ["relation", "access", "flow", "publication"]) assert.equal(steps.has(step), true, step);
});
