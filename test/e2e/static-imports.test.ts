import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ModuleKey, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { generous, good, observe, root, source } from "../fixtures/consumer.ts";

const entryText = 'import { width as alias } from "./relay.js"; const named=pick<alias>(); const literal=pick<4>(); function pick<N extends comptime<uint32>>():uint32{return N;}' + good;

function moduleInput(name: string, text: string) {
    return new SourceInput(new ModuleKey("app", name), name + ".ts", "src/" + name + ".ts", new TextEncoder().encode(text));
}

function inputs(annotation: string, extent = 4) {
    return [
        source(entryText),
        moduleInput("relay", 'export { extent as width } from "./values.js";'),
        moduleInput("values", "export const extent:" + annotation + " = " + extent + ";"),
    ];
}

function checkInputs(sources: SourceInput[]) {
    return checkSource(new SourceProject(ProjectRoot.application(root()), sources, [], generous));
}

test("a renamed re-export supplies the original named constant to an explicit static call slot", () => {
    for (const sources of [inputs("uint32"), [...inputs("uint32")].reverse()]) {
        const result = checkInputs(sources);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const view = observe(program);
        const imported = program.link(view.child(view.item(0), 0)).value();
        assert.equal(imported.valueCount(), 1);
        assert.equal(imported.typeDeclaration(), null);
        const original = imported.valueAt(0);
        const owner = program.declaration(original).value();
        assert.equal(owner.name(), "extent");
        assert.equal(owner.exported(), true);
        assert.equal(program.source(owner.module()).value().key().module(), "values");
        assert.equal(program.source(owner.module()).value().node(owner.definition()).value().kind(), "ModuleConstant");
        const call = view.child(view.item(1), 1);
        const argument = view.use(view.child(view.child(call, 1), 0));
        assert.equal(argument.kind(), "StaticArgument");
        assert.equal(argument.declaration().same(original), true);
        const value = program.type(argument.type()).value();
        assert.equal(value.kind(), "StaticValue");
        assert.equal(value.staticLow(), 4);
        assert.equal(value.staticHigh(), 0);
        assert.equal(value.staticDomain()?.same(owner.declaredType()), true);
        const selected = view.use(call);
        const term = selected.typeArgument(0);
        const entry = program.entry(selected.entry()).value();
        assert.equal(selected.argumentCount(), 0);
        assert.equal(selected.typeArgumentCount(), 1);
        assert.equal(term.same(argument.type()), true);
        assert.equal(entry.typeArgument(0).same(term), true);
        assert.equal(program.declaration(entry.declaration()).value().name(), "pick");
        const literalCall = view.child(view.item(2), 1);
        const literalArgument = view.use(view.child(view.child(literalCall, 1), 0));
        const literalSelected = view.use(literalCall);
        assert.equal(literalArgument.kind(), "StaticArgument");
        assert.equal(literalArgument.type().same(term), true);
        assert.equal(literalSelected.entry().same(selected.entry()), true);
        assert.equal(literalSelected.typeArgument(0).same(term), true);
        assert.equal(program.entries().count(), 2);
    }
});

test("an exported int32 constant is rejected at the static argument with the binder related", () => {
    const result = checkInputs(inputs("int32"));
    assert.equal(result.kind(), Rejected);
    assert.throws(() => result.program());
    const errors = result.diagnostics();
    assert.equal(errors.count(), 1);
    const error = errors.at(0);
    assert.equal(error.code(), "KIND03");
    assert.equal(error.span().start(), entryText.indexOf("pick<alias>") + 5);
    assert.equal(error.related().count(), 1);
    assert.equal(error.related().at(0).span().start(), entryText.indexOf("N extends comptime<uint32>"));
});

test("a foreign instance of the same named static call cannot cross into another project", () => {
    function read(extent: number) {
        const program = checkInputs(inputs("uint32", extent)).program();
        const { use, child, item } = observe(program);
        const call = use(child(item(1), 1));
        const instance = program.entry(call.entry()).value();
        assert.equal(use(item(1)).constant().low(), extent);
        assert.equal(program.type(instance.typeArgument(0)).value().staticLow(), extent);
        return { program, call, instance };
    }
    const first = read(4);
    const second = read(8);
    for (const [own, other] of [[first, second], [second, first]] as const) {
        const { program, instance } = own;
        for (const result of [
            program.declaration(other.instance.declaration()),
            program.type(other.instance.typeArgument(0)),
            program.entry(other.call.entry()),
            program.use(instance.body(), other.instance.context()),
        ]) {
            assert.equal(result.ok(), false);
            assert.equal(result.issue().code(), "REF02");
            assert.throws(() => result.value(), /Expected left arm/);
        }
    }
});

test("evaluated re-exports close aliases and signatures without erasing the supplied value", () => {
    const entry = 'import { extent } from "./relay.js";' +
        "class Dim<N extends comptime<uint32>> implements ImplicitlyCopyable{}" +
        "type Four=Dim<extent>;function input(value:Four):Dim<4>{return value;}";
    const modules = [
        source(entry + good),
        moduleInput("relay", 'export { extent } from "./values.js";'),
        moduleInput("values", "function identity<T extends ImplicitlyCopyable>(value:T):T{return value;}" +
            "export const extent:uint32=comptime(identity<uint32>(4));"),
    ];
    for (const order of [modules, [...modules].reverse()]) {
        const result = checkInputs(order);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { item, child, use } = observe(program);
        const imported = program.link(child(item(0), 0)).value().valueAt(0);
        const slot = use(child(child(item(2), 1), 1));
        assert.equal(slot.declaration().same(imported), true);
        const alias = program.declaration(use(item(2)).declaration()).value().declaredType();
        const signature = program.type(use(item(3)).callableType()).value();
        assert.equal(signature.parameterType(0).same(alias), true);
        assert.equal(signature.resultType().same(alias), true);
        assert.equal(program.type(alias).value().typeArgument(0).same(slot.type()), true);
        assert.equal(program.type(slot.type()).value().staticLow(), 4);
    }
});
