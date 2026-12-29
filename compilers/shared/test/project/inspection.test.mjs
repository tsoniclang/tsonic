import * as c from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";

function project(text, imports = {}, inspect = true) {
    const p = inspect ? c.createInspectionProject(false) : c.createProject(false);
    c.limitSource(p, 60, 1000000, 100000, 100);
    c.limitAnalysis(p, 128, 100000000, 1000);
    c.limitEvaluation(p, 10000, 128, 100000);
    c.beginAutoImports(p, "app", "tsonic.json", 0, 100);
    c.useAmbient(p, "app", "lang:all", "tsonic.json", 0, 8);
    for (const [name, source] of Object.entries({ "main.ts": text, ...imports })) {
        c.addModule(p, "app", name, Buffer.from(source));
        c.nameModule(p, name, name, "src/" + name);
    }
    c.addRoot(p, "app", "main.ts");
    return p;
}
function read(answer) {
    assert.equal(answer.kind, "Value", JSON.stringify(answer));
    return answer.value;
}
function modules(v) {
    return c.files(v).filter(file => read(c.fileInfo(v, file)).instance === "app");
}
function nodes(v, file) {
    const pending = [read(c.rootNode(v, file))];
    for (const node of pending) {
        for (const child of read(c.children(v, node))) pending.push(child.node);
    }
    return pending;
}
function text(v, site) {
    return read(c.sourceText(v, site.file, site.start, site.end));
}
function checked(source, imports) {
    const view = c.inspectProject(project(source, imports));
    assert.equal(c.outcome(view).kind, "Checked", JSON.stringify([c.outcome(view), c.findings(view)]));
    return view;
}

test("syntax only retains comments, CRLF, supplementary characters, parser context and one end", () => {
    const source = '/* leading */ import { val } from "./absent";\r\nexport const word = "😀"; // tail\r\n';
    const v = c.parseFile("one.ts", Buffer.from(source));
    assert.equal(c.outcome(v).kind, "Parsed", JSON.stringify(c.findings(v)));
    const file = read(c.files(v).at(0));
    const all = read(c.tokens(v, file));
    assert.equal(read(c.fileInfo(v, file)).length, source.length);
    assert.deepEqual(
        all.filter(t => t.kind.endsWith("Comment")).map(t => text(v, t.site)),
        ["/* leading */", "// tail"],
    );
    assert.equal(all.filter(t => t.site.start === source.length).length, 1);
    assert.equal(all.find(t => text(v, t.site) === '"😀"').site.line, 1);
    assert.equal(all.find(t => text(v, t.site) === "export").lineBefore, true);
    assert.equal(c.names(v, read(c.rootNode(v, file))).stage, "binding");
    assert.equal(c.sourceText(v, file, 0, source.length + 1).kind, "InvalidQuery");
    assert.equal(c.sourceText(v, file, 0.5, 1).kind, "InvalidQuery");
    assert.equal(c.files(v).at(1).kind, "InvalidQuery");
    assert.equal(c.files(v).at(-1).kind, "InvalidQuery");
    assert.equal(c.nodeInfo(v, file).kind, "InvalidQuery");
    const other = c.parseFile("one.ts", Buffer.from(source));
    assert.equal(c.fileInfo(other, file).kind, "InvalidQuery");
    assert.throws(() => {
        all[0].site.line = 123;
    }, TypeError);
    assert.equal(read(c.tokens(v, file))[0].site.line, 0);
});

test("the parser retains completed children and the refused span in a broken file", () => {
    const source = "export const x = 1;\nexport function broken( { /* open";
    const v = c.parseFile("bad.ts", Buffer.from(source));
    const file = c.files(v)[0];
    assert.equal(c.outcome(v).kind, "Rejected");
    assert.equal(read(c.fileInfo(v, file)).complete, false);
    assert.ok(c.findings(v).every(f => f.message && f.site.line === 1));
    assert.ok(c.findings(v).some(f => f.code === "SYN01"));
    assert.ok(nodes(v, file).some(node => text(v, read(c.nodeInfo(v, node)).site) === "x"));
    assert.equal(read(c.tokens(v, file)).filter(t => text(v, t.site) === "/* open").length, 1);
});

test("lookahead restores its token position and does not duplicate comments", () => {
    const source = "export function f(x:int32,y:int32): boolean { return x < /* one */ y && y > 0; }";
    const v = c.parseFile("compare.ts", Buffer.from(source));
    const file = c.files(v)[0];
    const tokens = read(c.tokens(v, file));
    assert.equal(tokens.filter(t => t.kind === "BlockComment").length, 1);
    for (let i = 1; i < tokens.length; i++) assert.ok(tokens[i - 1].site.end <= tokens[i].site.start);
    assert.equal(tokens.map(t => text(v, t.site)).join(""), source.replaceAll(" ", "").replace("/*one*/", "/* one */"));
});

test("type failures retain syntax, diagnostics and successful name resolution", () => {
    const source = "export function f(n: int32): string { return n; }";
    const v = c.inspectProject(project(source));
    const ordinary = c.checkSource(project(source, {}, false));
    assert.equal(c.outcome(v).kind, "Rejected");
    assert.ok(c.findings(v).length > 0);
    assert.deepEqual(
        c.findings(v).map(f => [f.code, f.site.start, f.site.end]),
        ordinary.diagnostics.map(f => [f.code, f.site.start, f.site.end]),
    );
    const [file] = modules(v);
    const matched = nodes(v, file)
        .flatMap(node => read(c.names(v, node)))
        .filter(use => read(c.nameInfo(v, use)).spelling === "n");
    assert.equal(matched.length, 2);
    assert.ok(read(c.declaration(v, matched[1])));
    assert.equal(read(c.declaration(v, matched[0])), read(c.declaration(v, matched[1])));
});

test("same-spelled parameters in two definitions retain separate identities", () => {
    const v = checked("export function a(x: int32): int32 {return x;} export function b(x: int32): int32 {return x;}");
    const uses = nodes(v, modules(v)[0])
        .flatMap(node => read(c.names(v, node)))
        .filter(use => read(c.nameInfo(v, use)).spelling === "x");
    const declarations = new Set(uses.map(use => read(c.declaration(v, use))));
    assert.equal(uses.length, 4);
    assert.equal(declarations.size, 2);
    for (const id of declarations) {
        assert.equal(read(c.declarationInfo(v, id)).name, "x");
        assert.equal(read(c.references(v, id)).length, 1);
    }
});

test("typed direct calls carry selected signatures, results and context identity", () => {
    const v = checked("function id<T>(x: T): T { return x; } export function f(): int32 { return id<int32>(42); }");
    const [file] = modules(v);
    const call = nodes(v, file).find(node => read(c.nodeInfo(v, node)).kind === "Call");
    assert.ok(call);
    const context = read(c.contexts(v, call))[0];
    assert.ok(context);
    const ty = read(c.expressionType(v, call, context));
    assert.equal(read(c.printType(v, ty)), "int32");
    const info = read(c.callInfo(v, call, context));
    assert.equal(info.dispatch, "direct");
    assert.equal(read(c.declarationInfo(v, info.declaration)).name, "id");
    assert.equal(read(c.printType(v, info.actuals[0])), "int32");
    assert.match(read(c.printSignature(v, info.signature)), /int32/);
    assert.equal(read(c.signatureInfo(v, info.signature)).result, ty);
    assert.equal(c.expressionType(v, call, ty).kind, "InvalidQuery");
    assert.equal(c.expressionType(v, read(c.rootNode(v, file)), context).kind, "InvalidQuery");
    assert.equal(c.inspectionNode, undefined);
});

test("input refusal and resource exhaustion retain their own outcomes", () => {
    const bad = c.parseFile("bad.ts", Buffer.from([255]));
    assert.equal(c.outcome(bad).kind, "InputIssue");
    assert.equal(c.outcome(bad).issue.code, "IN05");
    assert.equal(c.files(bad).length, 0);
    const p = c.createInspectionProject(false);
    c.limitSource(p, 1, 2, 16, 2);
    c.limitAnalysis(p, 32, 100000, 100);
    c.limitEvaluation(p, 32, 16, 64);
    c.addModule(p, "app", "entry.ts", Buffer.from("export function f():void {}"));
    c.addRoot(p, "app", "entry.ts");
    const limited = c.inspectProject(p);
    assert.equal(c.outcome(limited).kind, "Limit");
    assert.equal(c.files(limited).length, 0);
});
