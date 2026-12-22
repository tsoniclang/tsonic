import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected, type NodeRef } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

function refuse(text: string, code: string) {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.throws(() => outcome.program());
    const errors = outcome.diagnostics();
    assert.equal(errors.at(0).code(), code, text);
    return errors;
}

test("loop parts and exits expose actual nodes; only transfers leaving a scope cross its boundary", () => {
    const text = `function run(flag:boolean):void{
        for(let i:int32=0;i<4;i+=1){
            while(flag){if(i===2)break;continue;}
            if(flag)continue;
            if(i===1)break;
            return;
        }
    }`;
    const program = check(text + good).program();
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(0)).entry()).value();
    const root = entry.body();
    const loop = child(root, 0);
    const outer = use(loop);
    assert.equal(outer.branchOutcome(), "Either");
    assert.equal(outer.loopInitializer()?.same(child(loop, 0)), true);
    assert.equal(outer.loopTest()?.same(child(loop, 1)), true);
    assert.equal(outer.loopStep()?.same(child(loop, 2)), true);
    assert.equal(use(child(loop, 2)).kind(), "Discard");
    const body = outer.loopBody();
    assert.equal(body.same(child(loop, 3)), true);
    const inner = child(body, 0);
    const nested = use(inner).loopBody();
    assert.equal(use(inner).loopInitializer(), null);
    assert.equal(use(inner).loopTest()?.same(child(inner, 0)), true);
    assert.equal(use(inner).loopStep(), null);
    assert.throws(() => use(inner).scope());
    assert.throws(() => use(root).loopBody());
    assert.throws(() => outer.jumpTarget());
    const stop = child(child(nested, 0), 1);
    const again = child(nested, 1);
    const skip = child(child(body, 1), 1);
    const done = child(child(body, 2), 1);
    const returned = child(body, 3);
    for (const node of [stop, again]) assert.equal(use(node).jumpTarget().same(inner), true);
    for (const node of [skip, done]) assert.equal(use(node).jumpTarget().same(loop), true);
    const expect = (node: NodeRef, edges: [string, NodeRef][]) => {
        const scope = use(node).scope();
        const exits = program.exits(scope, entry.context()).value();
        assert.equal(exits.count(), edges.length);
        for (const [index, [kind, source]] of edges.entries()) {
            const exit = exits.at(index);
            assert.equal(exit.kind(), kind);
            assert.equal(exit.block().same(node), true);
            assert.equal(exit.scope().same(scope), true);
            assert.equal(exit.source().same(source), true);
        }
    };
    expect(nested, [["Break", stop], ["Continue", again]]);
    expect(body, [["Continue", skip], ["Break", done], ["Return", returned]]);
    expect(loop, [["Break", done], ["Return", returned], ["Normal", loop]]);
    expect(root, [["Return", returned], ["Normal", root]]);
});

test("all eight for header shapes have unambiguous roles and lexical initializer scope", () => {
    for (const init of ["", "let inner:int32=1"]) {
        for (const test of ["", "flag"]) {
            for (const step of ["", "next+=1"]) {
                const program = check("function run(flag:boolean):void{let next=0;for(" +
                    init + ";" + test + ";" + step + "){break;}}" + good).program();
                const { item, child, use } = observe(program);
                const loop = use(child(program.entry(use(item(0)).entry()).value().body(), 1));
                assert.equal(loop.loopInitializer() === null, init === "");
                assert.equal(loop.loopTest() === null, test === "");
                assert.equal(loop.loopStep() === null, step === "");
                assert.equal(loop.branchOutcome(), test === "" ? "Then" : "Either");
            }
        }
    }
    assert.equal(check("function run():void{let i=1;for(i=0;i<3;i+=1){const i=true;}i=3;}" + good).kind(), Accepted);
    refuse("function run():void{for(let i=0;i<3;i+=1){} i=3;}", "BIND04");
    for (const body of ["for(let i=0 i<3;i+=1){}", "for(;true;let i=1){}", "while(true)let i=1;",
        "for(;;)break label;", "while(true)", "for(;;)"]) refuse("function run():void{" + body + "}", "SYN03");
    for (const jump of ["break","continue"]) refuse("function run():void{if(false)" + jump + ";}", "LOOP01");
    refuse("function run():void{for(;1;){} }", "BODY03");
});

test("zero iterations, continue to step, constructor repetition and exit joins use different facts", () => {
    const run = (body: string) => "function run(flag:boolean):int32{let value:int32;" + body + "return value;}";
    for (const body of ["while(true){value=2;break;}", "for(;;){if(flag){value=2;break;}continue;}",
        "for(value=0;flag;value+=1){if(flag)continue;}", "for(;;){if(flag)value=1;else value=2;break;}",
        "while(true){if(flag)return 0;value=1;break;}"]) assert.equal(check(run(body) + good).kind(), Accepted, body);
    for (const body of ["while(flag){value=2;break;}", "for(;;){if(flag)break;value=1;break;}",
        "for(;flag;value+=1){if(flag)continue;value=1;}"]) refuse(run(body), "LOCAL01");
    const start = "class Cell{readonly x:int32;constructor(flag:boolean){";
    assert.equal(check(start + "for(;;){this.x=2;break;}}}" + good).kind(), Accepted);
    refuse(start + "while(flag){this.x=2;break;}}}", "FIELD01");
    const repeated = refuse(start + "for(;;){this.x=2;if(flag)break;}}}", "FIELD01");
    assert.equal(repeated.at(1).code(), "FIELD06");
    assert.equal(check("function run():int32{while(true){continue;}}" + good).kind(), Accepted);
    refuse("function run(flag:boolean):int32{while(flag){return 1;}}", "BODY01");
});

test("never in each for part has a separate execution position; unreachable updates do not exit", () => {
    for (const [statement, slot] of [
        ["for(stop();;){break;}", 0], ["for(;stop();){break;}", -1], ["for(;;stop()){continue;}", 0],
        ["for(;;stop()){break;}", 1]
    ] as const) {
        const program = check("function stop():never{for(;;){}}function run():void{" + statement + "}" + good).program();
        const { item, child, use } = observe(program);
        const entry = program.entry(use(item(1)).entry()).value();
        const loop = child(entry.body(), 0);
        const exits = program.exits(entry.scope(), entry.context()).value();
        assert.equal(exits.count(), 1);
        const edge = exits.at(0);
        assert.equal(edge.kind(), slot === 1 ? "Normal" : "NoReturn");
        assert.equal(edge.source().same(slot === 1 ? entry.body() : slot === -1 ? loop : child(loop, slot)), true);
    }
});

test("back edges invalidate earlier narrow reads and release only the final stable body", () => {
    const prefix = "function run(input:int32|null,flag:boolean):int32{let x=input;if(x===null)return 0;";
    const before = prefix + "while(flag){const y:int32=x;x=null;}return 1;}";
    assert.equal(refuse(before, "BODY02").at(0).span().start(), before.indexOf("x;x=null"));
    refuse(prefix + "while(flag){x=null;}return x;}", "BODY02");
    assert.equal(check(prefix + "while(x!==null){const y:int32=x;x=null;}return 1;}" + good).kind(), Accepted);
    assert.equal(check("function run(x:mut<int32|null>):int32{while(x===null)x=1;return x;}" + good).kind(), Accepted);
    const text = prefix + "while(flag){if(x===null)break;const old=x;x=null;}return 1;}";
    const program = check(text + good, new ProjectLimits(1, 2000, 2000, 0, 100, 10000, 2, evaluation)).program();
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(0)).entry()).value();
    const body = use(child(entry.body(), 2)).loopBody();
    assert.equal(use(child(body, 0)).branchOutcome(), "Either");
    assert.equal(program.type(use(child(body, 1)).type()).value().kind(), "Int32");
});

test("a repeated local uses its final inferred storage, payload grant and only its closed type instance", () => {
    const text = `function mutate(x:mut<int32>):void{x=1;}
        function identity<T>(x:T):void{}
        function run(input:mut<int32|null>,flag:boolean):void{
            if(input===null)return;
            while(flag){
                let y=input;
                identity(y);
                if(y!==null)mutate(y);
                input=null;
            }
        }`;
    const program = check(text + good, new ProjectLimits(1, 2000, 2000, 0, 100, 50000, 4, evaluation)).program();
    const { item, child, use } = observe(program);
    const run = program.entry(use(item(2)).entry()).value();
    const body = use(child(run.body(), 1)).loopBody();
    const declared = use(child(body, 0)).type();
    assert.equal(program.type(declared).value().kind(), "Union");
    const call = use(child(child(body, 1), 0));
    assert.equal(program.entry(call.entry()).value().typeArgument(0).same(declared), true);
    const update = use(child(child(child(body, 2), 1), 0));
    assert.equal(use(update.argumentAt(0)).storageType().same(declared), true);
    assert.equal(update.argumentPlace(0), "Payload");
    assert.equal(program.entries().count(), 4);
});

const cell = "class Cell{value:int32|null;constructor(value:int32|null){this.value=value;}}";
const narrow = "function step(value:int32,dst:mut<Cell>):void{dst.value=null;}";
const wide = "function step(value:int32|null,dst:Cell):void{}";
const left = "step(a.value,b)";
const right = "step(b.value,a)";

function cycle(body: string, family = narrow + wide) {
    return cell + family + `function run(a:mut<Cell>,b:mut<Cell>,n:uint32):void{
        if(a.value===null||b.value===null)return;
        for(let i:uint32=0;i<n;i+=1){${body}}
    }`;
}

test("selection cycles identify each dependent call, original test and intervening choice in either order", () => {
    for (const family of [narrow + wide, wide + narrow]) {
        for (const order of [[left, right], [right, left]]) {
            const text = cycle(order.join(";") + ";", family);
            const errors = refuse(text, "LOOP02");
            assert.equal(errors.count(), 2);
            for (const [slot, call] of order.entries()) {
                const issue = errors.at(slot);
                assert.equal(issue.code(), "LOOP02");
                assert.equal(issue.span().start(), text.indexOf(call));
                assert.equal(issue.related().count(), 2);
                assert.equal(issue.related().at(0).span().start(), text.indexOf(call === left ? right : left));
                assert.equal(issue.related().at(1).span().start(), text.indexOf(call === left ? "a.value" : "b.value"));
            }
        }
    }
    const three = cycle("step(a.value,b);step(b.value,c);step(c.value,a);")
        .replace("n:uint32", "c:mut<Cell>,n:uint32").replace("if(a.value","if(c.value===null||a.value");
    assert.equal(refuse(three, "LOOP02").count(), 3);
    for (const body of ["const value=a.value;step(value,b);" + right, left + ";if(n>1){" + right + ";continue;}",
        left + ";while(n>1){" + right + ";break;}", "if(n===0||a.value!==null)" + left + ";" + right,
        "if(a.value!==null||n===0)" + left + ";" + right]) refuse(cycle(body), "LOOP02");
});

test("fresh tests remove dependencies, common invalidations widen, break and return do not reach the header", () => {
    for (const [body, family, winners] of [
        ["if(a.value!==null)" + left + ";if(b.value!==null)" + right, narrow + wide, [1, 1]],
        [left + ";" + right, narrow + wide.replace("dst:Cell", "dst:mut<Cell>"), [2, 2]],
        [left + ";" + right + ";break;", narrow + wide, [1, 2]],
        [left + ";" + right + ";return;", narrow + wide, [1, 2]],
        [left + ";" + right + ";a.value=null;", narrow + wide, [2, 1]]
    ] as const) {
        const program = check(cycle(body, family) + good).program();
        const { use, item, child } = observe(program);
        const entry = program.entry(use(item(3)).entry()).value();
        const block = use(child(entry.body(), 1)).loopBody();
        for (const [slot, expected] of winners.entries()) {
            const statement = child(block, slot);
            const source = use(statement).kind() === "Branch" ? child(statement, 1) : statement;
            assert.equal(use(child(source, 0)).declaration().same(use(item(expected)).declaration()), true, body);
        }
    }
    assert.equal(check(cycle(left + ";if(n>1){" + right + ";return;}") + good).kind(), Accepted);
    assert.equal(check(cycle(left + ";if(b.value===null)return;" + right) + good).kind(), Accepted);
});

test("budget cuts never publish a partial round or convert a dependency cycle to a winner", () => {
    for (const ending of ["", "break;"]) {
        const text = cycle(left + ";" + right + ";" + ending) + good;
        const expected = ending === "" ? Rejected : Accepted;
        let complete = false;
        const sites = new Set<string>();
        for (let work = 0; work < 4000; work += 1) {
            const outcome = check(text, new ProjectLimits(1, text.length, 500, 2, 60, work, 6, evaluation));
            if (outcome.kind() === expected) {
                if (expected === Rejected) assert.equal(outcome.diagnostics().at(0).code(), "LOOP02");
                complete = true;
                break;
            }
            assert.equal(outcome.kind(), Limited);
            assert.throws(() => outcome.program());
            assert.equal(outcome.limit().dimension(), "work");
            const site = outcome.limit().site();
            if (site.operation() === "flow") sites.add(text.slice(site.span()?.start(), site.span()?.end()));
        }
        assert.equal(complete, true);
        assert.equal(sites.has(left), true);
        assert.equal(sites.has(right), true);
    }
    const error = check(cycle(left + ";" + right) + good, new ProjectLimits(1, 5000, 500, 1, 60, 100000, 6, evaluation));
    assert.equal(error.kind(), Limited);
    assert.equal(error.limit().site().operation(), "LOOP02");
    assert.throws(() => error.diagnostics());
});

test("a selection may not prove its own input by suppressing the back edge with never", () => {
    const gate = (stops: boolean) => stops ? "never{for(;;){}}" : "boolean{return false;}";
    for (const narrowStops of [true, false]) {
        const prefix = "function gate(item:int32):" + gate(narrowStops) +
            "function gate(item:int32|null):" + gate(!narrowStops) +
            "function run(value:mut<int32|null>,flag:boolean):void{if(value===null)return;while(flag){";
        for (const body of ["gate(value);value=null;", "((gate(value)));value=null;",
            "if(gate(value))value=null;", "if(flag){gate(value);value=null;}",
            "gate(value);if(flag){value=null;continue;}", "const snapshot=value;value=null;gate(snapshot);"]) {
            const text = prefix + body + "}}";
            const errors = refuse(text, "LOOP02");
            assert.equal(errors.count(), 1);
            const issue = errors.at(0);
            assert.equal(issue.span().start(), text.lastIndexOf("gate("));
            assert.equal(issue.related().at(0).span().start(), issue.span().start());
            assert.equal(issue.related().at(1).span().start(), text.indexOf("value==="));
        }
        for (const body of ["gate(value);break;", "gate(value);continue;", "gate(value);",
            "if(flag)gate(value);value=null;", "if(value!==null)gate(value);value=null;",
            "if(flag){gate(value);return;}value=null;"]) {
            assert.equal(check(prefix + body + "}}" + good).kind(), Accepted, body);
        }
        const program = check(prefix + "if(flag)gate(value);value=null;}}" + good).program();
        const { use, item, child } = observe(program);
        const entry = program.entry(use(item(2)).entry()).value();
        const loop = use(child(entry.body(), 1));
        const conditional = child(loop.loopBody(), 0);
        const call = use(child(child(conditional, 1), 0));
        assert.equal(call.declaration().same(use(item(1)).declaration()), true);
        const exits = program.exits(entry.scope(), entry.context()).value();
        assert.equal(exits.count(), narrowStops ? 2 : 3);
        if (!narrowStops) {
            assert.equal(exits.at(1).source().same(child(conditional, 1)), true);
            assert.equal(exits.at(1).kind(), "NoReturn");
        }
    }
});
