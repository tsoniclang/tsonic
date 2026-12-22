import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { check, evaluation, generous, good, observe, root, source } from "../fixtures/consumer.ts";

function accept(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function refuse(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const diagnostics = result.diagnostics();
    assert.equal(diagnostics.at(0).code(), code, text);
    return diagnostics.at(0);
}

const width = "function width<N extends comptime<uint32>>():uint32{return N;}";
const dim = "class Dim<N extends comptime<uint32>>{}";

test("the bound names a compiler declaration; an open read has a domain and a binder, not a guessed value", () => {
    const imported = 'import type {comptime as fixed, uint32 as size} from "tsonic/core";';
    const text = imported + "export function width<N extends fixed<size>>():size{return N;}";
    const input = new SourceProject(ProjectRoot.application(root()), [source(text + good)], [], generous, false);
    const program = checkSource(input).program();
    const { child, use, item } = observe(program);
    const definition = item(1);
    const parameter = child(child(definition, 1), 0);
    const bound = child(parameter, 1);
    assert.equal(use(bound).kind(), "StaticBound");
    const identity = use(child(bound, 0)).core();
    assert.ok(identity);
    assert.equal(program.core(identity).value().name(), "comptime");
    const domain = use(child(bound, 1)).type();
    const variable = program.type(use(parameter).type()).value();
    assert.equal(variable.kind(), "Variable");
    assert.equal(variable.staticDomain()?.same(domain), true);
    assert.equal(variable.variablePosition(), 0);
    assert.equal(variable.variableOwner().same(use(definition).declaration()), true);
    assert.equal(program.type(domain).value().kind(), "UInt32");
    assert.equal(program.type(domain).value().staticDomain(), null);
    const read = use(child(child(child(definition, 3), 0), 0));
    assert.equal(read.kind(), "StaticRead");
    assert.equal(read.type().same(domain), true);
    assert.equal(read.staticParameter().same(use(parameter).type()), true);
    assert.throws(() => read.constant().low());
    assert.throws(() => variable.staticLow());
    assert.equal(program.entries().count(), 1);
    refuse("type comptime<T>=T;" + width, "KIND01");
    const alias = "type uint32=boolean;" + width;
    const alternate = observe(accept(alias + "const flag=width<true>();"));
    assert.equal(alternate.use(alternate.item(2)).constant().boolean(), true);
    refuse(alias + "const number=width<1>();", "KIND03");
    refuse("type uint32=string;" + width, "KIND01");
});

test("equal normalized statics share an entry, while different values retain different read contexts", () => {
    const program = accept("const first=width<4>();const second=width<8>();const again=width<0x4>();" + width);
    const { child, use, item } = observe(program);
    const first = use(child(item(0), 1));
    assert.equal(program.entries().count(), 3);
    for (const [index, expected] of [4, 8, 4].entries()) {
        const call = child(item(index), 1);
        const literal = use(child(child(call, 1), 0));
        const selected = use(call);
        const entry = program.entry(selected.entry()).value();
        const term = selected.typeArgument(0);
        const value = program.type(term).value();
        assert.equal(use(item(index)).constant().low(), expected);
        assert.equal(selected.argumentCount(), 0);
        assert.equal(selected.typeArgumentCount(), 1);
        assert.equal(selected.entry().same(first.entry()), expected === 4);
        assert.equal(term.same(first.typeArgument(0)), expected === 4);
        assert.equal(entry.typeArgument(0).same(term), true);
        assert.equal(literal.kind(), "StaticArgument");
        assert.equal(literal.type().same(term), true);
        assert.equal(value.kind(), "StaticValue");
        assert.equal(value.staticDomain()?.same(entry.resultType()), true);
        assert.equal(value.staticLow(), expected);
        assert.equal(value.staticHigh(), 0);
        assert.throws(() => value.staticBoolean());
        const site = child(child(entry.body(), 0), 0);
        const read = program.use(site, entry.context()).value();
        assert.equal(read.constant().kind(), "UInt32");
        assert.equal(read.constant().low(), expected);
        assert.equal(program.type(read.staticParameter()).value().variableOwner().same(entry.declaration()), true);
    }
});

test("literal fitting is exact for signed and unsigned integer domains, including both 64-bit boundaries", () => {
    for (const size of [8, 16, 32, 64]) {
        for (const signed of [false, true]) {
            const domain = (signed ? "int" : "uint") + size;
            const stop = 1n << BigInt(signed ? size - 1 : size);
            const lower = signed ? -stop : 0n;
            const declaration = "function pick<N extends comptime<" + domain + ">>():" + domain + "{return N;}";
            for (const sample of [lower, stop - 1n]) {
                const program = accept("const value=pick<" + sample + ">();" + declaration);
                const { child, use, item } = observe(program);
                const concrete = program.type(use(child(item(0), 1)).typeArgument(0)).value();
                const bits = BigInt.asUintN(size, sample);
                assert.equal(concrete.staticHigh(), Number(bits >> 32n));
                assert.equal(concrete.staticLow(), Number(bits & 0xffffffffn));
                assert.equal(use(item(0)).constant().low(), concrete.staticLow());
                assert.equal(use(item(0)).constant().high(), concrete.staticHigh());
                assert.equal(concrete.staticDomain()?.same(use(item(0)).type()), true);
            }
            for (const sample of [lower - 1n, stop]) {
                const text = "const value=pick<" + sample + ">();" + declaration;
                const error = refuse(text, "KIND03");
                assert.equal(error.span().start(), text.indexOf(sample.toString()));
                assert.equal(error.related().at(0).span().start(), text.indexOf("N extends"));
            }
        }
    }
    const signed = "function pick<N extends comptime<int32>>():int32{return N;}";
    const normalized = observe(accept("const value=pick<- /* comment */ 0x10>();" + signed));
    assert.equal(normalized.use(normalized.item(0)).constant().low(), 0xffff_fff0);
});

test("static kind participates in selection; a boolean never denotes an integer or an ordinary type", () => {
    const truth = "function pick<B extends comptime<boolean>>():boolean{return comptime(!B);}";
    const count = "function pick<N extends comptime<uint32>>():uint32{return N;}";
    for (const order of [truth + count, count + truth]) {
        const program = accept("const a=pick<false>();const b=pick<0>();const c=pick<true>();" + order);
        const { child, use, item } = observe(program);
        const term = (index: number) => use(child(item(index), 1)).typeArgument(0);
        assert.equal(use(item(0)).constant().boolean(), true);
        assert.equal(use(item(1)).constant().low(), 0);
        assert.equal(use(item(2)).constant().boolean(), false);
        const flag = program.type(term(0)).value();
        assert.equal(flag.staticBoolean(), false);
        assert.throws(() => flag.staticHigh());
        assert.equal(term(0).same(term(1)), false);
        assert.equal(term(0).same(term(2)), false);
    }
    refuse("const out=pick<1>();" + truth, "KIND03");
    refuse("const out=pick<false>();" + count, "KIND03");
    refuse("const out=pick<3>();" + count + count.replaceAll("uint32", "uint64"), "CALL04");
    refuse(count + count.replaceAll("N", "M"), "BIND01");
    refuse("function id<T>():void{}function f():void{id<1>();}", "KIND03");
    refuse("const out=width<uint32>();" + width, "KIND03");
    refuse("const out=width();" + width, "CALL06");
});

test("the same static term flows through aliases, inferred shapes, member receivers and explicit forwarding", () => {
    const declarations = dim + "type Shape<N extends comptime<uint32>>=Dim<N>;" +
        "function merge<N extends comptime<uint32>>(left:Shape<N>,right:Dim<N>):uint32{return width<N>();}" + width;
    const body = "function run():uint32{return merge(new Dim<2>(),new Dim<0x2>());}";
    const program = accept(declarations + body);
    const { use, item, child } = observe(program);
    const entry = program.entry(use(item(4)).entry()).value();
    const merge = use(child(child(entry.body(), 0), 0));
    const left = program.type(use(merge.argumentAt(0)).type()).value();
    const argument = left.typeArgument(0);
    assert.equal(merge.typeArgument(0).same(argument), true);
    const inspect = program.entry(merge.entry()).value();
    const forward = program.use(child(child(inspect.body(), 0), 0), inspect.context()).value();
    assert.equal(forward.typeArgument(0).same(argument), true);
    assert.equal(program.type(argument).value().staticLow(), 2);
    refuse(declarations + body.replace("0x2", "3"), "CALL06");
    const receiver = accept("class Cell<N extends comptime<int8>>{width():int8{return N;}}" +
        "function read(c:Cell<-1>):int8{return c.width();}");
    const view = observe(receiver);
    const read = receiver.entry(view.use(view.item(1)).entry()).value();
    const call = view.use(view.child(view.child(read.body(), 0), 0));
    const method = receiver.entry(call.entry()).value();
    const node = view.child(view.child(method.body(), 0), 0);
    assert.equal(receiver.use(node, method.context()).value().constant().low(), 255);
    refuse("class Cell<N extends comptime<int8>>{static width():int8{return N;}}", "BIND04");
});

test("bounds, value namespace, ordinary types and higher kinds do not admit value lookalikes", () => {
    for (const bad of ["comptime", "comptime<string>", "comptime<float32>", "comptime<uint32,int32>",
        "comptime<boolean>&Copyable", "comptime<1>"]) {
        refuse("function f<N extends " + bad + ">():void{}", "KIND01");
    }
    refuse(width.replace("()", "(N:uint32)"), "BIND01");
    refuse(width.replace("return N;", "const N=uint32(0);return N;"), "BIND01");
    refuse(width.replace("return N;", "N=0;return N;"), "LOCAL02");
    refuse(width.replace("()", "(v:N)"), "KIND03");
    refuse(width.replace("return N;", "is<N>(N);return N;"), "KIND03");
    refuse(dim + "type Bad=Dim<uint32>;", "KIND03");
    refuse(dim + "type Use<F extends typefn<1>>=F<uint32>;type Bad=Use<Dim>;", "KIND02");
    refuse(dim + "type Bad<N extends comptime<int32>>=Dim<N>;", "KIND03");
    accept(width.replace("return N;", "{const N=3;N;}return N;"));
    const claim = "interface Count<N extends comptime<uint32>>{}class Good implements Count<4>{}";
    accept(claim);
    refuse(claim.replace("Count<4>", "Count<false>"), "KIND03");
    const contract = "interface Sized{size<N extends comptime<uint32>>():uint32;}" +
        "class Item implements Sized{size<M extends comptime<uint32>>():uint32{return M;}}";
    accept(contract);
    refuse(contract.replace("M extends comptime<uint32>", "M extends comptime<int32>"), "IMPL02");
});

test("closed shifts and reusable runtime calls consult static slots but not runtime arguments", () => {
    const shifts = "function scale<N extends comptime<uint32>>(v:int32):int32{return v<<N;}";
    const bad = "function run():int32{return scale<32>(1);}" + shifts;
    const finding = refuse(bad, "NUM04");
    assert.equal(finding.related().at(1).span().start(), bad.indexOf("scale<32>"));
    const text = "const result=scale<3>(1)+scale<0x3>(2)+scale<1>(3);" + shifts + good;
    const run = (work: number, instances: number) =>
        check(text, new ProjectLimits(1, text.length, 1000, 50, 100, work, instances, evaluation));
    const result = run(5000, 3).program();
    const view = observe(result);
    assert.equal(view.use(view.item(0)).constant().low(), 30);
    assert.equal(result.entries().count(), 3);
    assert.equal(run(5000, 2).limit().dimension(), "instances");
    for (let cut = 0; cut < 5000; cut += 1) {
        const answer = run(cut, 3);
        if (answer.kind() === Accepted) return;
        assert.equal(answer.kind(), Limited);
        assert.equal(answer.limit().dimension(), "work");
        assert.throws(() => answer.program());
    }
    assert.fail("Work never reached the actual static calls");
});
