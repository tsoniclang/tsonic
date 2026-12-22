import { exitNormal } from "../../dist/check/control.js";
import { useKind } from "../../dist/checked/use-kinds.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBodies } from "../../dist/check/bodies.js";
import { scopeExits } from "../fixtures/exits.ts";
import { resolved } from "../fixtures/declarations.ts";

test("void functions expose distinct checked entries and uses", () => {
    const { syntax, bindings, headers, reports } = resolved("function helper(): void {}\nexport function main(): void {}");
    const bodies = checkBodies(syntax, bindings, headers, reports);
    if (bodies === null) assert.fail();
    const helper = bindings.declarationAt(0);
    const main = bindings.declarationAt(1);
    const helperEntry = bodies.entryFor(helper);
    const mainEntry = bodies.entryFor(main);
    if (helperEntry === null || mainEntry === null) assert.fail();
    assert.notEqual(helperEntry.index(), mainEntry.index());
    const helperBody = bodies.entry(helperEntry);
    const mainBody = bodies.entry(mainEntry);
    const helperContext = bodies.contextFor(helperBody.body());
    const mainContext = bodies.contextFor(mainBody.body());
    if (helperContext === null || mainContext === null) assert.fail();
    assert.notEqual(helperContext.index(), mainContext.index());
    assert.equal(bodies.contextFor(syntax.file(0).root()), null);
    const checked = [
        { declaration: helper, body: helperBody, context: helperContext },
        { declaration: main, body: mainBody, context: mainContext },
    ];
    for (const current of checked) {
        const definition = bindings.definition(current.declaration);
        assert.equal(useKind(bodies, definition, current.context), "Function");
        assert.equal(syntax.childCount(definition), 3);
        const name = syntax.child(definition, 0);
        const annotation = syntax.child(definition, 1);
        const block = syntax.child(definition, 2);
        assert.equal(useKind(bodies, name, current.context), "DefiningName");
        assert.equal(useKind(bodies, annotation, current.context), "Annotation");
        assert.equal(useKind(bodies, block, current.context), "Block");
        assert.equal(current.body.callableType().index(), headers.callableType(syntax, current.declaration).index());
        assert.equal(current.body.resultType().index(), headers.resultType(syntax, current.declaration).index());
        const scope = bindings.blockScope(current.declaration);
        assert.equal(scopeExits(bodies, current.context, scope)?.[0]?.kind, exitNormal);
    }
    assert.equal(useKind(bodies, bindings.definition(helper), mainContext), null);
    assert.equal(useKind(bodies, bindings.definition(main), helperContext), null);
    assert.equal(scopeExits(bodies, mainContext, bindings.blockScope(helper)), null);
});

test("boolean body reports fallthrough and keeps main", () => {
    const source = "function helper(): boolean {}\nexport function main(): void {}";
    const { syntax, bindings, headers, reports } = resolved(source);
    const bodies = checkBodies(syntax, bindings, headers, reports);
    if (bodies === null) assert.fail();
    assert.equal(bodies.count(), 1);
    const helper = bindings.declarationAt(0);
    const main = bindings.declarationAt(1);
    assert.equal(bodies.entryFor(helper), null);
    assert.equal(bodies.contextFor(bindings.blockNode(bindings.blockScope(helper))), null);
    const mainEntry = bodies.entryFor(main);
    if (mainEntry === null) assert.fail();
    assert.equal(bodies.entry(mainEntry).declaration().index(), main.index());
    const diagnostics = reports.rejection(syntax);
    assert.equal(diagnostics.count(), 1);
    const failure = diagnostics.at(0);
    assert.equal(failure.code(), "BODY01");
    assert.equal(failure.span().start(), 28);
    assert.equal(failure.span().end(), 29);
    assert.equal(failure.expected(), "Boolean");
    assert.equal(failure.actual(), "Fallthrough");
    assert.equal(failure.related().count(), 1);
    assert.equal(failure.related().at(0).span().start(), 19);
    assert.equal(failure.related().at(0).span().end(), 26);
});

test("zero diagnostic cap stops at BODY01", () => {
    const source = "function helper(): boolean {}\nexport function main(): void {}";
    const { syntax, bindings, headers, reports } = resolved(source, 0);
    const bodies = checkBodies(syntax, bindings, headers, reports);
    assert.equal(bodies === null, true);
    assert.equal(reports.stopped(), true);
    assert.equal(reports.errorCount(), 0);
    assert.equal(checkBodies(syntax, bindings, headers, reports) === null, true);
    assert.equal(reports.stopped(), true);
    const limit = reports.limit();
    assert.equal(limit.site().operation(), "BODY01");
});
