import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ModuleKey, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

test("collection type identities survive aliases and a type-only re-export, not matching user spellings", () => {
    const bridge = new ModuleKey("app", "bridge");
    const text = 'import {FixedArray as Buffer, Fin as Cursor} from "tsonic/collections";' +
        'import type {Rows, Slot} from "./bridge.js";' +
        "type Direct=Buffer<boolean,4>;type Index=Cursor<4>;" +
        "type Forwarded=Rows<boolean,4>;type Next=Slot<4>;" +
        "class FixedArray<T,N extends comptime<uint32>>{}class Fin<N extends comptime<uint32>>{}" +
        "type Mine=FixedArray<boolean,4>;type Position=Fin<4>;";
    const exported = 'export type {FixedArray as Rows, Fin as Slot} from "tsonic/collections";';
    const inputs = [source(text + good), new SourceInput(bridge, "bridge.ts", "src/bridge.ts", new TextEncoder().encode(exported))];
    const result = checkSource(new SourceProject(ProjectRoot.application(root()), inputs, [], generous));
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, child, use } = observe(program);
    assert.equal(program.modules().count(), 2);
    for (const [slot, name] of ["FixedArray", "Fin"].entries()) {
        const direct = program.link(child(item(0), slot)).value();
        const forward = program.link(child(item(1), slot)).value();
        assert.equal(forward.standardModule(), null);
        assert.equal(forward.valueCore(), null);
        const peer = program.source(forward.source()).value();
        assert.equal(peer.key().compare(bridge), 0);
        const group = peer.node(peer.root()).value().children().at(0);
        const link = program.link(peer.node(group).value().children().at(slot)).value();
        const role = direct.typeCore();
        assert.ok(role);
        const declaration = program.core(role).value();
        assert.equal(declaration.kind(), "Collection");
        assert.equal(declaration.module(), "Collections");
        assert.equal(declaration.name(), name);
        for (const edge of [direct, link]) {
            assert.equal(edge.standardModule(), "Collections");
            assert.throws(() => edge.source());
        }
        for (const edge of [direct, link, forward]) {
            assert.equal(edge.typeCore()?.same(role), true);
            assert.equal(edge.typeDeclaration(), null);
        }
        const head = (index: number) => use(child(child(item(index), 1), 0));
        assert.equal(head(2 + slot).core()?.same(role), true);
        assert.equal(head(4 + slot).core()?.same(role), true);
        const canonical = use(item(2 + slot)).type();
        assert.equal(canonical.same(use(item(4 + slot)).type()), true);
        assert.equal(program.type(canonical).value().kind(), name);
        const local = head(8 + slot);
        assert.equal(local.core(), null);
        assert.equal(local.declaration().same(use(item(6 + slot)).declaration()), true);
        assert.equal(canonical.same(use(item(8 + slot)).type()), false);
    }
});

test("compiler vocabulary must come from its defining library, even with the prelude disabled", () => {
    for (const [name, module] of [["Fin", "core"], ["FixedArray", "core"], ["int32", "collections"]] as const) {
        const text = 'import {' + name + '} from "tsonic/' + module + '";';
        const result = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text + good)], [], generous, false));
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().at(0).code(), "LINK03");
        assert.equal(result.diagnostics().at(0).span().start(), text.indexOf(name));
    }
});

test("the default prelude supplies neither collection", () => {
    for (const operand of ["FixedArray<boolean,4>", "Fin<4>"]) {
        const result = check("type Missing=" + operand + ";" + good);
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().at(0).code(), "BIND02");
    }
});
