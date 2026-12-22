import { typeName } from "../../dist/model/type-names.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { bindProject } from "../../dist/binding/scopes.js";
import { ProjectLimits, ProjectRoot, SourceProject } from "@tsonic/host";
import { resolveHeaders } from "../../dist/signatures/headers.js";
import { evaluation, root, source } from "../fixtures/consumer.ts";
import { discovered, resolved } from "../fixtures/declarations.ts";

test("layout uses only physically stored slots and reports the exact expanding edge before any body work", () => {
    const pair = "class Pair<A,B> {item:B;}";
    const start = pair + "type Wrap<T> = Pair<boolean,T>;";
    const bad = start + "class Bad<T> {item:Wrap<Bad<Pair<T,T>>>;}";
    const { reports, syntax } = resolved(bad);
    assert.equal(reports.errorCount(), 1);
    const issue = reports.rejection(syntax).at(0);
    assert.equal(issue.code(), "SIG06");
    assert.equal(issue.span().start(), bad.indexOf("Wrap<Bad"));
    assert.equal(issue.span().end(), bad.lastIndexOf(";"));
    assert.equal(issue.related().at(0).span().start(), bad.indexOf("Bad<T>"));
    const valid = start + "class Valid<T> {item:Pair<Valid<T>,Wrap<Wrap<T>>>;}";
    assert.equal(resolved(valid).reports.errorCount(), 0);
    assert.equal(resolved(start + "@reference class Link<T> {item:Wrap<Link<T>>;}").reports.errorCount(), 0);
});

test("class member and parameter namespaces are bound before any declaration requests a body", () => {
    const text = "class A<T> {private readonly x:T; constructor(x:T){}} class B {x:string;constructor(x:string){}}";
    const { reports, syntax, bindings, headers } = resolved(text);
    assert.equal(reports.errorCount(), 0);
    assert.equal(headers.count(), 6);
    for (const position of [0, 3]) {
        const owner = bindings.declarationAt(position);
        const field = bindings.declarationAt(position + 1);
        const initializer = bindings.initializer(owner);
        assert.ok(initializer);
        assert.equal(initializer.index(), position + 2);
        assert.equal(bindings.parent(initializer)?.index(), owner.index());
        assert.equal(bindings.parent(field)?.index(), owner.index());
        assert.equal(bindings.instanceMember(owner, bindings.nameNode(field))?.index(), field.index());
        assert.equal(bindings.family(syntax.nameId(bindings.nameNode(initializer))), null);
        const input = headers.types().parameterType(headers.callableType(syntax, initializer), 0);
        assert.equal(input.index(), headers.declaredType(syntax, field).index());
        assert.equal(syntax.readonlyField(bindings.definition(field)), position === 0);
        assert.equal(typeName(headers.types().kind(input)), position === 0 ? "Variable" : "String");
        assert.throws(() => headers.callableType(syntax, field));
        assert.throws(() => headers.annotation(syntax, initializer));
    }
});

test("every storage work cut is sticky and separate from alias or signature admission", () => {
    const text = "class Inner<T>{value:T;} class Outer {x:Inner<boolean | string>;}";
    const size = resolved(text).syntax.count();
    const run = (work: number) => {
        const limits = new ProjectLimits(1, text.length, size, 0, 20, work, 0xffff_ffff, evaluation);
        const { closure, syntax, reports } = discovered(new SourceProject(ProjectRoot.application(root()), [source(text)], [], limits, true));
        const bindings = bindProject(syntax, closure, true, reports);
        assert.ok(bindings);
        const headers = resolveHeaders(bindings, reports);
        return { headers, reports, syntax, bindings };
    };
    const stops: number[] = [];
    let completed = false;
    for (let work = size * 2; work < size * 2 + 64; work += 1) {
        const { headers, reports, bindings } = run(work);
        if (headers !== null) {
            assert.equal(reports.errorCount(), 0);
            completed = true;
            break;
        }
        assert.equal(reports.stopped(), true);
        assert.equal(resolveHeaders(bindings, reports), null);
        const issue = reports.limit();
        if (issue.site().operation() !== "storage") continue;
        assert.equal(issue.dimension(), "work");
        stops.push(issue.site().span()?.start() ?? -1);
    }
    assert.equal(completed, true);
    assert.deepEqual(stops, [text.indexOf("T;"), ...Array.from({ length: 7 }, () => text.indexOf("Inner<boolean"))]);
});
