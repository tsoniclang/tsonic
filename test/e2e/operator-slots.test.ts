import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const row = `class Row {
    left:int32;
    right:int32;
    constructor(left:int32,right:int32){this.left=left;this.right=right;}
}`;
const pairing = `public static [operators.multiply](a:Row,b:Column):int32 {
    return a.left*b.left+a.right*b.right;
}`;
const product = row + row.replace("Row", "Column").replace(/}$/, pairing + "}");
const cell = "class Cell { static [operators.add](a:Cell,b:uint8):Cell{return new Cell();} }";
const main = (body: string) => "export function main():void{" + body + "}";

function refuse(text: string, expected: string): void {
    const outcome = check(text);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), expected, text);
    assert.throws(() => outcome.program());
}

test("right-owned row product keeps the called slot, original operand identities and source order", () => {
    const program = check(product + main("new Row(1,2)*new Column(3,4);")).program();
    const { child, item, use } = observe(program);
    const definition = child(item(1), 4);
    const key = child(definition, 2);
    assert.equal(use(key).kind(), "OperatorKey");
    assert.equal(use(key).operator(), "Multiply");
    const table = use(key).core();
    assert.ok(table);
    assert.equal(program.core(table).value().name(), "operators");
    const base = use(child(key, 0));
    assert.equal(base.kind(), "OperatorBase");
    assert.equal(base.core()?.same(table), true);
    assert.equal(use(child(key, 1)).kind(), "DefiningName");

    const body = program.entry(program.root().entry()).value().body();
    const node = child(child(body, 0), 0);
    const call = use(node);
    assert.equal(call.kind(), "OperatorCall");
    assert.equal(call.operator(), "Multiply");
    assert.equal(call.entry().same(use(definition).entry()), true);
    assert.equal(call.callableType().same(use(definition).callableType()), true);
    assert.equal(call.declaration().same(use(definition).declaration()), true);
    assert.equal(call.argumentCount(), 2);
    for (const slot of [0, 1]) {
        assert.equal(call.argumentAt(slot).same(child(node, slot)), true);
        assert.equal(call.argumentAccess(slot), "ReadArgument");
        assert.equal(use(call.argumentAt(slot)).type().same(use(item(slot)).type()), true);
    }
    assert.equal(program.type(call.type()).value().kind(), "Int32");
    assert.throws(() => call.callee());
    assert.throws(() => call.receiver());
    assert.throws(() => call.operandDomain());
    assert.throws(() => call.arithmeticPolicy());
    refuse(product + main("new Column(3,4)*new Row(1,2);"), "CALL03");
    refuse(product + main("Column.multiply(new Row(1,2),new Column(3,4));"), "FIELD04");
});

test("both owners compete, one shared owner enters once and normal names never join the slot", () => {
    const left = "static [operators.add](a:Left,b:Right):void{}";
    const right = "static [operators.add](a:Right,b:Left):void{}";
    const headers = "class Left{" + left + "}class Right{" + right + "}";
    const both = main("new Left()+new Right();new Right()+new Left();");
    const program = check(headers + both).program();
    const { child, item, use } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    for (const slot of [0, 1]) {
        const call = use(child(child(body, slot), 0));
        assert.equal(call.declaration().same(use(child(item(slot), 1)).declaration()), true);
    }
    refuse(headers.replace(right, left) + main("new Left()+new Right();"), "CALL04");
    const shared = "class Pair {static add():void{} static [operators.add](a:Pair,b:Pair):void{}}";
    assert.equal(check(shared + main("new Pair()+new Pair();Pair.add();")).kind(), Accepted);
    refuse("class Left{" + left + left + "}class Right{}" + good, "BIND01");
});

test("only a bound compiler table introduces a slot, with one participating class and two ordinary reads", () => {
    const renamed = 'import {operators as ops, uint8} from "tsonic/core";' + cell.replace("operators", "ops");
    const explicit = (input: string) => checkSource(new SourceProject(ProjectRoot.application(root()),
        [source(input + main("new Cell()+0;"))], [], generous, false));
    assert.equal(explicit(renamed).kind(), Accepted);
    assert.equal(explicit(cell).diagnostics().at(0).code(), "BIND04");
    refuse("class operators{}" + cell + good, "OP01");
    refuse(cell.replace("add", "power") + good, "OP01");
    refuse(cell.replace("static", "private static") + good, "OP02");
    refuse(cell.replace("a:Cell", "a:mut<Cell>") + good, "OP02");
    refuse(cell.replace(",b:uint8", "") + good, "OP02");
    refuse(cell.replace("a:Cell", "a:int32") + good, "OP03");
});

test("literals wait for either operator owner and only the selected overload sets their domain", () => {
    const alternate = "static [operators.add](a:Cell,b:boolean):void{}";
    const directions = "static [operators.add](a:int8,b:Cell):void{}";
    const text = cell.replace(/}$/, alternate + directions + "}") + main("new Cell()+255;(-128)+new Cell();new Cell()+true;");
    const program = check(text).program();
    const { use, child } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    const first = use(child(child(body, 0), 0));
    const second = use(child(child(body, 1), 0));
    assert.equal(program.type(use(first.argumentAt(1)).type()).value().kind(), "UInt8");
    assert.equal(program.type(use(second.argumentAt(0)).type()).value().kind(), "Int8");
    assert.equal(program.type(use(child(child(body, 2), 0)).type()).value().kind(), "Void");
    refuse(text.replace("255", "256"), "CALL03");
    refuse(text.replace("-128", "-129"), "CALL03");
});

test("outer results cannot select a slot through a nested arithmetic expression on either side", () => {
    for (const onLeft of [true, false]) {
        const parameters = onLeft ? "value:Cell,part:" : "part:";
        const tail = onLeft ? "" : ",value:Cell";
        const exact = "static [operators.add](" + parameters + "int32" + tail + "):boolean{return true;}";
        const narrow = "static [operators.add](" + parameters + "uint8" + tail + "):uint8{return part;}";
        const input = onLeft ? "value+(1+2)" : "(1+2)+value";
        const text = (members: string, result: string) => "class Cell{" + members + "}" +
            "function run(value:Cell):" + result + "{return " + input + ";}" + good;
        assert.equal(check(text(narrow, "uint8")).kind(), Accepted);
        for (const members of [exact + narrow, narrow + exact]) {
            assert.equal(check(text(members, "boolean")).kind(), Accepted);
            refuse(text(members, "uint8"), "BODY02");
        }
    }
});

test("all five operators support writing back a real result into a single exclusive destination", () => {
    for (const [key, token, operation] of [
        ["add", "+", "Add"], ["subtract", "-", "Subtract"], ["multiply", "*", "Multiply"],
        ["divide", "/", "Divide"], ["remainder", "%", "Remainder"],
    ] as const) {
        const declaration = cell.replace(".add", "." + key);
        const body = main("let cell=new Cell();(cell)" + token + "=4;");
        const program = check(declaration + body).program();
        const { child, use } = observe(program);
        const entry = program.entry(program.root().entry()).value();
        const update = use(child(child(entry.body(), 1), 0));
        assert.equal(update.kind(), "OperatorUpdate");
        assert.equal(update.operator(), operation);
        assert.equal(program.type(update.type()).value().kind(), "Void");
        assert.equal(program.type(program.type(update.callableType()).value().resultType()).value().kind(), "Nominal");
        assert.equal(use(child(update.argumentAt(0), 0)).kind(), "LocalPlace");
        refuse(declaration.replace(":Cell{return new Cell();", ":boolean{return true;") + body, "BODY02");
        refuse(declaration.replace("b:uint8", "b:Cell") + body.replace("=4;", "=cell;"), "ACCESS03");
    }
});

test("an update that cannot return has no writeback edge and a user slot has no intrinsic overflow check", () => {
    const stop = "function stop():never{return stop();}";
    const abort = cell.replace(":Cell{return new Cell();", ":never{return stop();");
    const update = "function noExit():boolean{let value=new Cell();value+=1;}";
    assert.equal(check(abort + stop + update + good).kind(), Accepted);
    refuse(cell + update + good, "BODY01");
    refuse(cell + main("checked(new Cell()+1);"), "NUM03");
    assert.equal(check(cell + main("checked(new Cell()+(1+1));")).kind(), Accepted);
});

test("every work cut withholds the operator use, including each competing candidate and access replay", () => {
    const text = cell.replace(/}$/, "static [operators.add](a:Cell,b:boolean):void{}}") + main("let cell=new Cell();cell+=4;");
    const sites: string[] = [];
    let accepted = false;
    for (let work = 0; work < 1500; work += 1) {
        const outcome = check(text, new ProjectLimits(1, text.length, 200, 5, 20, work, 0xffff_ffff, evaluation));
        if (outcome.kind() === Accepted) {
            accepted = true;
            break;
        }
        assert.equal(outcome.kind(), Limited);
        const site = outcome.limit().site();
        if (site.span()?.start() === text.lastIndexOf("cell+=")) sites.push(site.operation());
        assert.throws(() => outcome.program());
    }
    assert.equal(accepted, true);
    assert.equal(sites.filter(site => site === "candidate").length, 6);
    assert.equal(sites.includes("access"), true);
});
