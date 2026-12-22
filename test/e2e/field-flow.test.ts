import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

const cell = `class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}`;
const pair = `class Pair {
    left:Cell;
    right:Cell;
    constructor(){this.left=new Cell(1);this.right=new Cell(2);}
}`;
const controls = `function reset(item:mut<int32|null>):void{item=null;}
function increment(item:mut<int32>):void{item+=1;}`;
const prefix = cell + pair + controls;
const inspect = `function inspect(pair:mut<Pair>):int32{
    if(pair.left.value===null)return -1;
    increment((pair.left.value));
    reset(pair.right.value);
    return pair.left.value;
}`;

function refuse(source: string, code: string) {
    const outcome = check(source + good);
    assert.equal(outcome.kind(), Rejected, source);
    assert.throws(() => outcome.program());
    const error = outcome.diagnostics().at(0);
    assert.equal(error.code(), code, source);
    return error;
}

test("field refinement addresses the tested payload while the field declaration retains the whole slot", () => {
    const program = check(prefix + inspect + good).program();
    const { item, child, use } = observe(program);
    const body = program.entry(use(item(4)).entry()).value().body();
    const call = use(child(child(body, 1), 0));
    const other = use(child(child(body, 2), 0));
    assert.equal(call.argumentPlace(0), "Payload");
    assert.equal(other.argumentPlace(0), "Whole");
    const selected = child(call.argumentAt(0), 0);
    const field = use(selected);
    const name = use(child(selected, 1));
    const returned = use(child(child(body, 3), 0));
    assert.equal(field.kind(), "FieldRead");
    assert.equal(name.kind(), "FieldName");
    assert.equal(returned.kind(), "FieldCopy");
    assert.equal(field.type().same(returned.type()), true);
    assert.equal(program.type(field.type()).value().kind(), "Int32");
    assert.equal(program.type(field.storageType()).value().kind(), "Union");
    assert.equal(name.type().same(field.storageType()), true);
    assert.equal(returned.storageType().same(field.storageType()), true);
    assert.equal(use(other.argumentAt(0)).declaration().same(field.declaration()), true);
    assert.equal(use(other.argumentAt(0)).type().same(field.storageType()), true);
    assert.throws(() => name.storageType());
    assert.throws(() => call.receiverPlace());
    assert.throws(() => other.updatePlace());
});

test("writes to overlapping prefixes and mutable receivers kill descendants; siblings and exiting arms do not", () => {
    const checkPath = (effect: string) => prefix + `function read(pair:mut<Pair>,flag:boolean):int32{
        if(pair.left.value===null)return 0;
        ${effect}
        return pair.left.value;
    }`;
    for (const effect of ["pair.left.value=null;", "reset(pair.left.value);", "pair.left.reset();",
        "pair.left=new Cell(null);", "pair=new Pair();", "if(flag)pair.left.reset();"]) {
        const source = checkPath(effect);
        assert.equal(refuse(source, "BODY02").span().start(), source.lastIndexOf("pair.left.value"));
    }
    for (const effect of ["pair.right.value=null;", "pair.right.reset();", "if(flag)pair.right.reset();",
        "pair.left.value+=1;", "if(flag){pair.left.reset();return 1;}", "{let pair=new Pair();pair.left.reset();}"]) {
        assert.equal(check(checkPath(effect) + good).kind(), Accepted, effect);
    }
    refuse(checkPath("reset(pair.left.value);increment(pair.left.value);"), "CALL03");
    const reset = "function replace(item:mut<Pair>):boolean{item=new Pair();return true;}";
    const condition = (test: string) => cell + pair + reset +
        "function read(p:mut<Pair>):int32{if(" + test + ")return p.left.value;return 0;}";
    refuse(condition("p.left.value!==null&&replace(p)"), "BODY02");
    assert.equal(check(condition("replace(p)&&p.left.value!==null") + good).kind(), Accepted);
});

test("payload updates and methods cannot switch the enclosing case but can replace a field inside it", () => {
    const source = cell + `function run(c:mut<Cell|null>):int32{
        if(c===null || c.value===null)return 0;
        (c.value)+=1;
        (c).reset();
        return c.value??0;
    }`;
    const program = check(source + good).program();
    const { item, child, use } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const update = use(child(child(body, 1), 0));
    const method = use(child(child(body, 2), 0));
    assert.equal(update.updatePlace(), "Payload");
    assert.equal(method.receiverPlace(), "Payload");
    assert.equal(method.receiverAccess(), "Mut");
    assert.throws(() => method.updatePlace());
    assert.throws(() => update.receiverPlace());
    refuse(source.replace("c.value??0", "c.value"), "BODY02");
    const mutable = source.replace("(c).reset();", "replace(c);") +
        "function replace(item:mut<Cell>):void{item=new Cell(null);}";
    assert.equal(check(mutable + good).kind(), Accepted);
    refuse(mutable.replace("c.value??0", "c.value"), "BODY02");
    const operation = source.replace("reset(this:", "static [operators.add](a:Cell,b:int32):Cell{return new Cell(null);}reset(this:")
        .replace("(c).reset();", "c+=1;");
    assert.equal(check(operation + good).kind(), Accepted);
    refuse(operation.replace("c.value??0", "c.value"), "BODY02");
    const direct = source.replace("mut<Cell|null>", "mut<Cell>").replace("c===null || ", "");
    const simple = check(direct + good).program();
    const probe = observe(simple);
    const whole = simple.entry(probe.use(probe.item(1)).entry()).value().body();
    assert.equal(probe.use(probe.child(probe.child(whole, 2), 0)).receiverPlace(), "Whole");
});

test("independent roots, temporaries and a constructor receiver cannot be mistaken for another stored value", () => {
    const repeated = cell + "function get():Cell{return new Cell(3);}" +
        "function read():int32{if(get().value===null)return 1;return get().value;}";
    refuse(repeated, "BODY02");
    refuse(cell + "function run(a:Cell,b:Cell):int32{if(a.value===null)return 1;return b.value;}", "BODY02");
    const self = cell.replace("this.value=value;", "this.value=value;if(this.value!==null)this.value+=1;")
        .replace("reset(this:", "read():int32{if(this.value===null)return 1;return this.value;}reset(this:");
    assert.equal(check(self + good).kind(), Accepted);
    refuse(self.replace("this.value=value;", "this.value;this.value=value;"), "FIELD05");
});

test("grants overlap at prefixes, not at disjoint sibling fields with the same declaration", () => {
    const source = cell + pair + "function take(first:mut<int32>,second:mut<int32>):void{}" +
        "function run(p:mut<Pair>):void{if(p.left.value===null||p.right.value===null)return;take(p.left.value,p.right.value);}";
    assert.equal(check(source + good).kind(), Accepted);
    refuse(source.replace("p.left.value,p.right.value", "p.left.value,p.left.value"), "ACCESS03");
    refuse(source.replace("first:mut<int32>", "first:mut<Pair>").replace("take(p.left.value,", "take(p,"), "ACCESS03");
    refuse(source.replace("second:mut<int32>", "second:mut<Cell>").replace(",p.right.value);", ",p.left);"), "ACCESS03");
});

test("the same field declaration has distinct storage under different generic receivers", () => {
    const header = "class Box<T extends ImplicitlyCopyable>{field:T|null;constructor(v:T|null){this.field=v;}}";
    const source = header + `function read(a:Box<boolean>|Box<int32>):int32{
        if(is<Box<boolean>>(a)){if(a.field===null)return 2;if(a.field)return 3;}
        else{if(a.field===null)return 4;return a.field;}
        return 5;
    }`;
    assert.equal(check(source + good).kind(), Accepted);
    const projected = header + "function get<T extends ImplicitlyCopyable>(x:Box<T>,fallback:T):origins<T,x|fallback>{" +
        "if(x.field===null)return fallback;return x.field;}function run(x:Box<int32>):int32{return get(x,3);}";
    const program = check(projected + good).program();
    const { item, child, use } = observe(program);
    const run = program.entry(use(item(2)).entry()).value();
    const get = program.entry(use(child(child(run.body(), 0), 0)).entry()).value();
    const field = program.use(child(child(get.body(), 1), 0), get.context()).value();
    assert.equal(field.type().same(get.typeArgument(0)), true);
    const storage = program.type(field.storageType()).value();
    assert.equal(storage.kind(), "Union");
    assert.equal(storage.alternativeCount(), 2);
});

test("stopping before a projected grant, prefix kill or join cannot publish a stale use", () => {
    const text = prefix + inspect.replace("reset(pair.right.value);", "pair.right.reset();pair.left.reset();if(pair.left.value===null)return 0;") + good;
    const sites = new Set<string>();
    for (let work = 0; work < 3000; work += 1) {
        const outcome = check(text, new ProjectLimits(1, text.length, 1000, 10, 100, work, 20, evaluation));
        if (outcome.kind() === Accepted) {
            assert.equal(sites.has("access:" + text.indexOf("(pair.left.value)", text.indexOf("increment(("))), true);
            assert.equal(sites.has("flow:" + text.indexOf("pair.left.reset()")), true);
            return;
        }
        assert.equal(outcome.kind(), Limited);
        assert.throws(() => outcome.program());
        const point = outcome.limit().site();
        sites.add(point.operation() + ":" + point.span()?.start());
    }
    assert.fail("no full flow result");
});
