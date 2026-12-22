import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ModuleKey, ProjectLimits, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

function reject(text: string, code: string) {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.throws(() => outcome.program());
    const first = outcome.diagnostics().at(0);
    assert.equal(first.code(), code, text);
    return first;
}

const drawable = "interface Drawable { draw(): int32; }";
const resizable = "interface Resizable { resize(this: mut<this>, size:uint32):void; }";
const pixel = "class Pixel implements Drawable, Resizable { draw():int32{return 1;}" +
    "resize(this:mut<Pixel>, amount:uint32):void{} }";

test("only declared conformance supplies checked method witnesses; requirements have no executable entries", () => {
    const text = drawable + resizable + pixel + "class Coincidence{draw():int32{return 0;}}" + good;
    const program = check(text).program();
    const { item, child, use } = observe(program);
    assert.equal(program.entries().count(), 4);
    const contract = use(item(1));
    assert.equal(contract.kind(), "Interface");
    const declared = program.declaration(contract.declaration()).value().declaredType();
    assert.ok(contract.type().same(declared));
    assert.equal(program.type(declared).value().kind(), "Interface");
    const draw = use(child(item(0), 1));
    const resize = use(child(item(1), 1));
    assert.equal(resize.kind(), "Requirement");
    assert.equal(resize.receiverAccess(), "Mut");
    assert.equal(draw.receiverAccess(), "Read");
    assert.throws(() => resize.entry());
    const signature = program.type(resize.callableType()).value();
    assert.equal(signature.parameterCount(), 1);
    assert.equal(signature.parameterAccess(0), "ReadArgument");
    assert.equal(program.type(signature.parameterType(0)).value().kind(), "UInt32");
    const self = program.type(use(child(child(item(1), 1), 1)).type()).value();
    assert.equal(self.kind(), "Self");
    assert.equal(self.selfOwner().same(contract.declaration()), true);
    assert.throws(() => self.nominalDeclaration());
    const heads = child(item(2), 1);
    const first = child(heads, 0);
    const second = child(heads, 1);
    assert.equal(use(second).declaration().same(contract.declaration()), true);
    assert.equal(program.implementation(first, draw.declaration()).value().same(use(child(item(2), 2)).declaration()), true);
    assert.equal(program.implementation(second, resize.declaration()).value().same(use(child(item(2), 3)).declaration()), true);
    assert.equal(program.implementation(second, draw.declaration()).issue().code(), "REF04");
    assert.equal(program.implementation(first, use(child(item(3), 1)).declaration()).issue().code(), "REF04");
    assert.equal(program.implementation(item(3), draw.declaration()).issue().code(), "REF04");
    const peer = observe(check(text).program());
    const crossed = peer.use(peer.child(peer.item(0), 1)).declaration();
    assert.equal(program.implementation(first, crossed).issue().code(), "REF02");
    assert.equal(program.implementation(peer.child(peer.child(peer.item(2), 1), 0), draw.declaration()).issue().code(), "REF02");
});

test("matching requires public instance methods, exact access, arity, arguments and result", () => {
    const missing = drawable + "class Dot implements Drawable{static draw():int32{return 3;}}";
    const absent = reject(missing, "IMPL01");
    assert.equal(absent.span().start(), missing.lastIndexOf("Drawable"));
    assert.equal(absent.related().at(0).span().start(), missing.indexOf("draw"));
    for (const member of ["private draw():int32{return 3;}", "draw():uint32{return 3;}",
        "draw(n:uint32):int32{return 3;}", "draw<T>():int32{return 3;}",
        "draw(this:mut<Dot>):int32{return 3;}", "draw:int32; constructor(){this.draw=1;}"]) {
        const text = drawable + "class Dot implements Drawable{" + member + "}";
        const error = reject(text, "IMPL02");
        assert.equal(error.span().start(), text.indexOf("draw", drawable.length));
        assert.equal(error.related().at(0).span().start(), text.indexOf("draw"));
    }
    reject(resizable + "class Dot implements Resizable{resize(size:uint32):void{}}", "IMPL02");
    reject(resizable + "class Dot implements Resizable{resize(this:mut<Dot>,size:mut<uint32>):void{}}", "IMPL02");
    assert.equal(check(drawable + "function store(x:Drawable):void{}type Stored=Drawable;" + good).kind(), Accepted);
    const constrained = "interface Equal{compare(other:this):boolean;}";
    reject(constrained + "function store(x:Equal):void{}", "CAP01");
    reject(constrained + "type Illegal=Equal;", "CAP01");
    reject("function bad():this{}", "SIG09");
    reject("interface A{run(x:int32,x:int32):void;}", "BIND01");
    reject("interface A{run():void;run():void;}", "BIND01");
});

test("one requirement specializes independently for each receiver, enclosing argument and method binder", () => {
    const definition = "interface Sink<T>{accept<U>(x:T,other:this,more:U):void;}";
    const sink = "class Bucket<T> implements Sink<T>{accept<V>(y:T,self:Bucket<T>,last:V):void{}}";
    const other = "class Drawer implements Sink<string>{accept<W>(s:string,self:this,w:W):void{}}";
    const text = sink + definition + other;
    const program = check(text + good).program();
    const { item, child, use } = observe(program);
    const applied = child(child(item(0), 2), 0);
    const contract = use(child(item(1), 2)).declaration();
    const header = use(child(item(0), 3));
    assert.equal(use(applied).kind(), "ConstraintApplication");
    assert.equal(use(child(applied, 1)).type().same(use(child(child(item(0), 1), 0)).type()), true);
    assert.equal(header.kind(), "MethodTemplate");
    assert.equal(program.implementation(child(applied, 0), contract).value().same(header.declaration()), true);
    assert.equal(program.entries().count(), 1);
    reject(text.replace("last:V", "last:T"), "IMPL02");
    reject(text.replace("self:this", "self:Bucket<string>"), "IMPL02");
    reject(text.replace("Sink<T>{accept<V>", "Sink<int32>{accept<V>"), "IMPL02");
    reject(text.replace("Sink<string>", "Sink<void>"), "SIG01");
    reject(text.replace("Sink<string>", "Sink"), "SIG03");
    reject(text.replace("Sink<string>", "Sink<int32,int32>"), "SIG03");
    reject(drawable + "class Dot implements Drawable<int32>{draw():int32{return 1;}}", "SIG04");
    reject("class Dot implements Movable<int32>{}", "SIG04");
    reject("type Alias=string;interface K<T>{} class C implements K<Alias>,K<string>{}", "BIND01");
});

test("a forwarded type-only contract retains its actual declaration across files and decoded method spellings", () => {
    const rows = [
        source('import type { Print as Show } from "./via.js";class P implements Show {render():string{return "ok";}}' + good),
        new SourceInput(new ModuleKey("app", "via"), "via.ts", "via.ts",
            new TextEncoder().encode('export type { Text as Print } from "./source.js";')),
        new SourceInput(new ModuleKey("app", "source"), "source.ts", "source.ts",
            new TextEncoder().encode("export interface Text { r\\u0065nder():string }"))
    ];
    const program = checkSource(new SourceProject(ProjectRoot.application(root()), rows, [], generous)).program();
    const { item, child, use } = observe(program);
    const head = child(child(item(1), 1), 0);
    const definition = program.declaration(use(head).declaration()).value();
    assert.equal(definition.name(), "Text");
    const unit = program.source(definition.module()).value();
    const requirement = unit.node(definition.definition()).value().children().at(1);
    assert.equal(program.implementation(head, use(requirement).declaration()).value().same(use(child(item(1), 2)).declaration()), true);
});

test("every interface fan-out and substitution cut stops before publishing an incomplete conformance", () => {
    const input = "interface Task<T>{run(value:T):void;\nfinish():void}" +
        "class Work implements Task<int32>{run(other:int32):void{}finish():void{}}" + good;
    const owners = new Set<string>();
    let accepted = false;
    for (let work = 0; work < 800; work += 1) {
        const result = check(input, new ProjectLimits(1, input.length, 100, 5, 50, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            accepted = true;
            break;
        }
        assert.equal(result.kind(), Limited);
        assert.throws(() => result.program());
        owners.add(result.limit().site().operation());
    }
    assert.equal(accepted, true);
    assert.equal(owners.has("conformance"), true);
    assert.equal(owners.has("substitution"), true);
});
