import * as c from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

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
        for (const child of read(c.children(v, node))) {
            pending.push(child.node);
        }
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
    const bad = c.files(v).at(-1);
    bad.kind = "Value";
    assert.equal(c.files(v).at(-1).kind, "InvalidQuery");
    file.index = 3;
    assert.equal(c.fileInfo(v, { ...file }).kind, "InvalidQuery");
    assert.equal(read(c.fileInfo(v, file)).length, source.length);
    all[0].site.line = 123;
    assert.equal(read(c.tokens(v, file))[0].site.line, 0);
});

test("module paths and text literals expose decoded values alongside their original spelling", () => {
    const source = 'import { x } from "./\\u0061"; export const s = "b\\nc";';
    const v = c.parseFile("main.ts", Buffer.from(source));
    const file = c.files(v)[0];
    const facts = nodes(v, file)
        .map(node => read(c.nodeInfo(v, node)))
        .filter(row => row.value !== null);
    assert.deepEqual(facts.map(row => [row.kind, row.value, text(v, row.site)]).sort(), [
        ["ModulePath", "./a", '"./\\u0061"'],
        ["TextLiteral", "b\nc", '"b\\nc"'],
    ]);
});

test("the parser retains completed children and the refused span in a broken file", () => {
    const source = "export const x = 1;\nexport function broken( { /* open";
    const v = c.parseFile("bad.ts", Buffer.from(source));
    const file = c.files(v)[0];
    assert.equal(c.outcome(v).kind, "Rejected");
    assert.equal(read(c.fileInfo(v, file)).complete, false);
    assert.ok(c.findings(v).every(f => f.message && f.site.line === 1));
    assert.ok(c.findings(v).some(f => f.code === "SYN01"));
    const outcome = c.outcome(v);
    outcome.kind = "Parsed";
    assert.equal(c.outcome(v).kind, "Rejected");
    const finding = c.findings(v)[0];
    const count = finding.related.count();
    finding.site.line = 123;
    finding.related.push(finding.site);
    assert.equal(c.findings(v)[0].site.line, 1);
    assert.equal(c.findings(v)[0].related.count(), count);
    assert.ok(nodes(v, file).some(node => text(v, read(c.nodeInfo(v, node)).site) === "x"));
    assert.equal(read(c.tokens(v, file)).filter(t => text(v, t.site) === "/* open").length, 1);
});

test("lookahead restores its token position and does not duplicate comments", () => {
    const source = "export function f(x:int32,y:int32): boolean { return x < /* one */ y && y > 0; }";
    const v = c.parseFile("compare.ts", Buffer.from(source));
    const file = c.files(v)[0];
    const tokens = read(c.tokens(v, file));
    assert.equal(tokens.filter(t => t.kind === "BlockComment").length, 1);
    for (let i = 1; i < tokens.length; i++) {
        assert.ok(tokens[i - 1].site.end <= tokens[i].site.start);
    }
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

for (const [example, closed] of [
    ["named", "uint8"],
    ["scalar", "uint16"],
    ["identity", null],
]) {
    test("the inspected subject of base has the definition's identity in " + example, () => {
        const source = new URL("../cases/corpus/generics/where/bases/" + example + ".ts", import.meta.url);
        const v = checked(readFileSync(source, "utf8"));
        const all = nodes(v, modules(v)[0]);
        const at = spelling =>
            all.find(node => {
                const info = read(c.nodeInfo(v, node));
                return info.kind === "Call" && text(v, info.site) === spelling;
            });
        const call = at("base(k)");
        const contexts = read(c.contexts(v, call));
        assert.equal(contexts.length, closed === null ? 1 : 2);
        const open = read(c.expressionType(v, call, contexts[0]));
        const projection = read(c.typeInfo(v, open));
        assert.equal(projection.kind, "base");
        assert.equal(projection.parts.count(), 1);
        const subject = read(projection.parts.at(0));
        assert.equal(read(c.printType(v, subject)), "K");
        const operand = read(c.children(v, call)).find(child => text(v, read(c.nodeInfo(v, child.node)).site) === "k");
        assert.equal(read(c.expressionType(v, operand.node, contexts[0])), subject);
        const target = closed === null ? at("base(n)") : call;
        const context = closed === null ? read(c.contexts(v, target))[0] : contexts[1];
        const type = read(c.expressionType(v, target, context));
        assert.equal(read(c.printType(v, type)), closed ?? "uint8");
        assert.equal(read(c.typeInfo(v, type)).kind, "primitive");
        assert.equal(read(c.typeInfo(v, open)).parts[0], subject);
    });
}

test("a scalar refinement keeps its base and fixed inputs through transparent aliases", () => {
    const v = checked(`
        import { comptime, where } from "lang:comptime";
        function valid(low: int32, n: int32, high: int32): boolean { return low <= n && n <= high; }
        type Between<L extends comptime<int32>, H extends comptime<int32>> = int32 & where<valid, L, _, H>;
        type Month = Between<1, 12>;
        type CalendarMonth = Month;
        function keep(n: CalendarMonth): CalendarMonth { return n; }
        export function run(): CalendarMonth { return keep(Between<1, 12>(5)); }
    `);
    const call = nodes(v, modules(v)[0]).find(node => read(c.nodeInfo(v, node)).kind === "Call");
    const type = read(c.expressionType(v, call, read(c.contexts(v, call))[0]));
    const info = read(c.typeInfo(v, type));
    assert.equal(info.kind, "refinement");
    assert.equal(info.parts.count(), 0);
    assert.equal(read(c.printType(v, info.base)), "int32");
    const base = read(c.typeInfo(v, info.base));
    assert.equal(base.base, null);
    assert.equal(base.conditions.count(), 0);
    assert.equal(info.conditions.count(), 1);
    const condition = read(info.conditions.at(0));
    assert.equal(condition.name, "valid");
    assert.deepEqual(
        condition.inputs.map(input => read(c.printType(v, input))),
        ["1", "12"],
    );
    assert.ok(condition.inputs.every(input => read(c.typeInfo(v, input)).kind === "static"));
    const low = read(condition.inputs.at(0));
    condition.inputs[0] = info.base;
    condition.name = "changed";
    const fresh = read(c.typeInfo(v, type)).conditions[0];
    assert.equal(fresh.name, "valid");
    assert.equal(fresh.inputs[0], low);
    assert.equal(c.typeInfo(c.parseFile("a.ts", Buffer.from("")), low).kind, "InvalidQuery");
});

test("a conversion omits every occurrence of its supplied scalar from the condition", () => {
    const v = checked(`
        import { where } from "lang:comptime";
        function matches(x: int32, y: int32): boolean { return x === y; }
        type Same = int32 & where<matches, _, _>;
        export function run(): Same { return Same(3); }
    `);
    const call = nodes(v, modules(v)[0]).find(node => read(c.nodeInfo(v, node)).kind === "Call");
    const type = read(c.expressionType(v, call, read(c.contexts(v, call))[0]));
    const info = read(c.typeInfo(v, type));
    assert.equal(info.kind, "refinement");
    assert.equal(info.conditions.count(), 1);
    const [condition] = info.conditions;
    assert.equal(condition.name, "matches");
    assert.equal(condition.inputs.count(), 0);
});

test("typed direct calls carry selected signatures, results and context identity", () => {
    const v = checked(
        "function id<T extends Copy>(x: T): T { return x; } export function f(): int32 { return id<int32>(42); }",
    );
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
    const selected = read(c.signatureInfo(v, info.signature));
    assert.equal(selected.result, ty);
    assert.equal(selected.declaration, info.declaration);
    assert.equal(selected.inputs[0].name, "x");
    assert.equal(selected.inputs[0].type, ty);
    assert.equal(selected.parameters[0].name, "T");
    assert.equal(selected.parameters[0].bounds.count(), 1);
    const declared = read(c.declarationInfo(v, info.declaration));
    assert.equal(declared.signatures.count(), 1);
    assert.equal(read(c.signatureInfo(v, declared.signatures[0])).inputs[0].name, "x");
    assert.equal(read(c.printType(v, read(c.signatureInfo(v, declared.signatures[0])).result)), "T");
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

function occurrences(v, file, spelling) {
    return nodes(v, file)
        .flatMap(node => read(c.names(v, node)))
        .filter(use => read(c.nameInfo(v, use)).spelling === spelling);
}

function calls(v, file) {
    const result = [];
    for (const node of nodes(v, file)) {
        if (read(c.nodeInfo(v, node)).kind !== "Call") {
            continue;
        }
        for (const context of read(c.contexts(v, node))) {
            const target = read(c.callInfo(v, node, context));
            if (target) {
                result.push({ target, node, context });
            }
        }
    }
    return result;
}

test("two generic applications keep their own substitution and one declaration", () => {
    const v = checked(`
        function id<T extends Copy>(x:T):T{return x;}
        export function a():int32{return id<int32>(42);}
        export function b():boolean{return id<boolean>(true);}
    `);
    const found = calls(v, modules(v)[0]);
    assert.equal(found.length, 2);
    const [a, b] = found;
    assert.equal(a.target.declaration, b.target.declaration);
    assert.notEqual(a.target.signature, b.target.signature);
    assert.ok(a.target.instance);
    assert.ok(b.target.instance);
    assert.notEqual(a.target.instance, b.target.instance);
    assert.notEqual(a.context, b.context);
    assert.equal(c.expressionType(v, a.node, b.context).kind, "InvalidQuery");
    const identifier = nodes(v, modules(v)[0]).find(node => {
        const site = read(c.nodeInfo(v, node)).site;
        return text(v, site) === "x" && read(c.contexts(v, node)).length > 0;
    });
    assert.ok(identifier);
    const definitions = read(c.contexts(v, identifier));
    const uses = definitions.map(ctx => read(c.contextInfo(v, ctx)));
    assert.deepEqual(
        uses.map(info => info.specialized),
        [false, true, true],
    );
    assert.equal(uses[0].instance, null);
    assert.equal(uses[0].actuals.length, 0);
    assert.ok(uses.every(info => info.declaration === a.target.declaration));
    for (const { target } of found) {
        const index = uses.findIndex(info => info.instance === target.instance);
        assert.ok(index > 0);
        assert.equal(uses[index].actuals[0], target.actuals[0]);
        assert.equal(read(c.expressionType(v, identifier, definitions[index])), target.actuals[0]);
    }
    for (const { target, node, context } of found) {
        const type = read(c.expressionType(v, node, context));
        assert.equal(target.actuals[0], type);
        assert.equal(read(c.signatureInfo(v, target.signature)).result, type);
    }
    assert.deepEqual(
        found.map(({ target }) => read(c.printType(v, target.actuals[0]))),
        ["int32", "boolean"],
    );
});

test("calls through a function value have no invented declaration", () => {
    const v = checked("export function apply(f: (n: int32) => int32, n: int32): int32 { return f(n); }");
    const [{ target }] = calls(v, modules(v)[0]);
    assert.equal(target.dispatch, "value");
    assert.equal(target.declaration, null);
    const signature = read(c.signatureInfo(v, target.signature));
    assert.equal(signature.inputs[0].type, signature.result);
    assert.equal(read(c.printType(v, signature.result)), "int32");
});

test("method and field reads retain the declaring class and parameter names", () => {
    const v = checked(`
        class Counter {
            size: int32;
            constructor(n:int32){ this.size=n; }
            add(by:int32):int32{return this.size+by;}
        }
        export function f(counter: Counter):int32{return counter.add(1);}
    `);
    const [{ target }] = calls(v, modules(v)[0]);
    const type = read(c.typeInfo(v, target.receiver));
    const members = read(c.members(v, target.receiver));
    const method = members.find(m => m.name === "add");
    const field = members.find(m => m.name === "size");
    assert.equal(method.declaration, target.declaration);
    assert.ok(read(c.references(v, method.declaration)).some(use => read(c.nameInfo(v, use)).spelling === "add"));
    assert.ok(read(c.references(v, field.declaration)).some(use => read(c.nameInfo(v, use)).spelling === "size"));
    assert.equal(read(c.declarationInfo(v, method.declaration)).parent, type.declaration);
    assert.equal(read(c.signatureInfo(v, method.signatures[0])).inputs[0].name, "by");
    assert.equal(read(c.printType(v, field.type)), "int32");
    assert.equal(field.signatures.count(), 0);
});

test("member types follow each receiver while their original declarations stay open", () => {
    const v = checked(`
        class Box<T extends Copy> {
            value:T;
            constructor(x:T){this.value=x;}
            get():T {return this.value;}
            unused():T {return this.value;}
        }
        class Outer<U extends Copy> {
            b:Box<U>;
            constructor(item:owned<Box<U>>){this.b=move(item);}
            read():U{return this.b.get();}
        }
        export function numberOf(x:Outer<int32>):int32 {return x.read();}
        export function flagOf(x:Outer<boolean>):boolean {return x.read();}
    `);
    const targets = calls(v, modules(v)[0]).map(call => call.target);
    const print = type => read(c.printType(v, type));
    const member = (type, name) => read(c.members(v, type)).find(row => row.name === name);
    const receiver = name => targets.find(call => print(call.receiver) === name);
    const original = receiver("Box<U>").declaration;
    for (const arg of ["int32", "boolean", "U", "int32"]) {
        const box = receiver("Box<" + arg + ">");
        if (arg !== "U") {
            const outer = receiver("Outer<" + arg + ">");
            assert.equal(member(outer.receiver, "b").type, box.receiver);
        }
        const getter = member(box.receiver, "get");
        const field = member(box.receiver, "value");
        assert.equal(getter.declaration, original);
        assert.equal(print(field.type), arg);
        assert.equal(print(getter.type), "() => " + arg);
        assert.equal(read(c.signatureInfo(v, getter.signatures[0])).result, field.type);
        assert.equal(read(c.signatureInfo(v, box.signature)).result, field.type);
        const unused = member(box.receiver, "unused");
        assert.equal(read(c.signatureInfo(v, unused.signatures[0])).result, field.type);
        const construct = member(box.receiver, "constructor");
        assert.equal(print(construct.type), "(" + arg + ") => void");
        assert.equal(print(read(c.declarationInfo(v, original)).type), "() => T");
    }
    assert.equal(c.outcome(v).kind, "Checked");
    assert.deepEqual(c.findings(v), []);
});

test("separate imports of the same spelling resolve across a renamed export", () => {
    const v = checked(
        `
        import { first } from "./one";
        import { second } from "./two";
        export function sum():int32 {return first()+second();}
    `,
        {
            "one.ts": 'import { pick } from "./a"; export function first():int32 {return pick();}',
            "two.ts": 'import { pick } from "./b"; export function second():int32 {return pick();}',
            "a.ts": "function select():int32{return 1;} export { select as pick };",
            "b.ts": "export function pick():int32{return 2;}",
        },
    );
    const ids = new Map(modules(v).map(file => [read(c.fileInfo(v, file)).module, file]));
    const targets = ["one.ts", "two.ts"].map(name => {
        const file = ids.get(name);
        const use = occurrences(v, file, "pick").at(-1);
        const target = read(c.declaration(v, use));
        assert.equal(target, calls(v, file)[0].target.declaration);
        assert.ok(read(c.references(v, target)).includes(use));
        return target;
    });
    assert.notEqual(targets[0], targets[1]);
    assert.deepEqual(
        targets.map(id => read(c.declarationInfo(v, id)).name),
        ["select", "pick"],
    );
});

test("a rejected argument never publishes a tentative call", () => {
    const v = c.inspectProject(
        project('function pick(n:int32):int32{return n;} export function f():int32 {return pick("abc");}'),
    );
    assert.equal(c.outcome(v).kind, "Rejected");
    const file = modules(v)[0];
    const call = nodes(v, file).find(node => read(c.nodeInfo(v, node)).kind === "Call");
    assert.ok(call);
    const contexts = c.contexts(v, call);
    if (contexts.kind === "Value") {
        for (const context of contexts.value) {
            assert.equal(read(c.callInfo(v, call, context)), null);
        }
    } else {
        assert.equal(contexts.kind, "Unavailable");
    }
    assert.ok(c.findings(v).length);
});

test("the written use and the selected overloaded member point at the same definition", () => {
    const v = checked(`
        class Choice {
            get(n:int32):int32 {return n;}
            get(flag:boolean):boolean {return flag;}
        }
        export function choose(x:Choice):boolean{return x.get(true);}
    `);
    const file = modules(v)[0];
    const [{ target }] = calls(v, file);
    const declaration = read(c.declarationInfo(v, target.declaration));
    assert.equal(read(c.signatureInfo(v, target.signature)).inputs[0].name, "flag");
    assert.match(text(v, declaration.site), /flag:boolean/);
    const [use] = read(c.references(v, target.declaration));
    assert.equal(read(c.declaration(v, use)), target.declaration);
});

test("an interface requirement stays attached to the open call", () => {
    const v = checked(`
        interface Show { show(n:int32):int32; }
        class Item implements Show { show(n:int32):int32 {return n;} }
        function show<T extends Show>(item:T):int32 {return item.show(1);}
        export function run():int32 {return show(new Item());}
    `);
    const chosen = calls(v, modules(v)[0]).find(row => row.target.dispatch === "requirement");
    assert.ok(chosen);
    const declared = read(c.declarationInfo(v, chosen.target.declaration));
    assert.equal(declared.name, "show");
    assert.equal(read(c.declarationInfo(v, declared.parent)).name, "Show");
});

test("a loan keeps the input origin on the selected signature", () => {
    const v = checked(`
        class Item {}
        function borrowItem(value: Item):borrow<Item,value>{return value;}
        export function use(item: Item):void {const lent=borrowItem(item);}
    `);
    const [{ target }] = calls(v, modules(v)[0]);
    const signature = read(c.signatureInfo(v, target.signature));
    assert.equal(signature.resultAccess, "borrow");
    assert.equal(signature.origins[0].input, 0);
    assert.equal(signature.inputs[0].name, "value");
});

test("closed contexts follow forwarded type and comptime arguments in order", () => {
    const v = checked(`
        function id<T extends Copy, N extends comptime<uint32>>(x:T):T{return x;}
        function via<T extends Copy, N extends comptime<uint32>>(x:T):T{return id<T, N>(x);}
        export function a():int32{return via<int32, 3>(42);}
        export function b():boolean{return via<boolean, 5>(true);}
    `);
    const sites = calls(v, modules(v)[0]);
    const named = name => sites.filter(site => read(c.declarationInfo(v, site.target.declaration)).name === name);
    const outer = named("via");
    assert.equal(outer.length, 2);
    const inner = named("id");
    assert.equal(inner.length, 3);
    assert.equal(inner[0].target.instance, null);
    for (const { target } of outer) {
        const selected = inner.find(site => read(c.contextInfo(v, site.context)).instance === target.instance);
        assert.ok(selected);
        const info = read(c.contextInfo(v, selected.context));
        assert.equal(info.specialized, true);
        assert.equal(info.receiver, null);
        assert.deepEqual([...info.actuals], [...target.actuals]);
        assert.deepEqual([...selected.target.actuals], [...target.actuals]);
        assert.equal(read(c.typeInfo(v, info.actuals[1])).kind, "static");
        assert.equal(
            read(c.printType(v, info.actuals[1])),
            read(c.printType(v, info.actuals[0])) === "int32" ? "3" : "5",
        );
        assert.ok(selected.target.instance);
        assert.notEqual(selected.target.instance, target.instance);
        assert.equal(read(c.signatureInfo(v, selected.target.signature)).result, target.actuals[0]);
        info.actuals.length = 0;
        info.instance = null;
        const again = read(c.contextInfo(v, selected.context));
        assert.equal(again.instance, target.instance);
        assert.deepEqual([...again.actuals], [...target.actuals]);
    }
});

test("a proof of an uncalled generic definition does not publish a concrete instance", () => {
    const v = checked("export function id<T extends Copy>(x:T):T {return x;}");
    const file = modules(v)[0];
    const typed = nodes(v, file).flatMap(node => [...read(c.contexts(v, node))]);
    assert.ok(typed.length > 0);
    for (const context of typed) {
        const info = read(c.contextInfo(v, context));
        assert.equal(info.specialized, false);
        assert.equal(info.instance, null);
        assert.equal(info.actuals.length, 0);
    }
});

function refusedStatement(source, statement, code, message) {
    const start = source.lastIndexOf(statement);
    const view = c.inspectProject(project(source));
    assert.deepEqual(
        c.findings(view).map(f => [f.code, f.message, f.site.start, f.site.end]),
        [[code, message, start, start + statement.length]],
        source,
    );
}

test("jumps out of finally are refused at the complete statement, including dead paths", () => {
    const loop = body => `export function run(): void { outer: while (true) { try {} finally { ${body} } } }`;
    for (const [source, jump] of [
        ["export function f(): int32 { try { return 0; } finally { return 7; } }", "return 7;"],
        ["export function f(): void { try {} finally { { return; } } }", "return;"],
        [loop("break;"), "break;"],
        [loop("continue;"), "continue;"],
        [loop("while (true) { break outer; }"), "break outer;"],
        [loop("while (true) { continue outer; }"), "continue outer;"],
        [loop("if (false) { break; }"), "break;"],
        [loop("switch (1) { case 1: continue outer; default: {} }"), "continue outer;"],
        [loop("try {} finally { break outer; }"), "break outer;"],
        [loop("while (true) { try {} finally { continue; } }"), "continue;"],
        [loop("try {} finally {} continue;"), "continue;"],
        ['export function f(): void { try {} finally { throw new Error("dead"); return; } }', "return;"],
        ["export class C { f(this: C): void { try {} finally { return; } } }", "return;"],
        ["export function f(): void { const g = (): void => { try {} finally { return; } }; g(); }", "return;"],
        ["export async function f(): Task<void> { try {} finally { return; } }", "return;"],
        ["export function* f(): Sequence<int32> { try {} finally { return; } }", "return;"],
        ["export async function* f(): AsyncSequence<int32> { try {} finally { return; } }", "return;"],
        [
            "export function f<T>(x: T): T { try { throw new Error('x'); } finally { return move(x); } }",
            "return move(x);",
        ],
    ]) {
        refusedStatement(source, jump, "FINALLY01", "A return, break or continue cannot leave a finally block.");
    }
});

test("finally cannot offer or delegate items, regardless of reachability or suspension in try", () => {
    const message = "A finally block cannot yield a value.";
    for (const body of [
        "try {} finally { yield 7; }",
        "try { yield 1; } finally { yield 7; }",
        "try {} finally { { yield 7; } }",
        "try {} finally { try {} finally { yield 7; } }",
        "try {} finally { if (false) yield 7; }",
        'try {} finally { throw new Error("dead"); yield 7; }',
    ]) {
        for (const signature of ["function* f(): Sequence<int32>", "async function* f(): AsyncSequence<int32>"]) {
            refusedStatement(`export ${signature} { ${body} }`, "yield 7;", "FINALLY02", message);
        }
    }
    for (const signature of ["function* f(): Sequence<int32>", "async function* f(): AsyncSequence<int32>"]) {
        for (const prefix of ["", "if (false) "]) {
            refusedStatement(
                `export ${signature} { try {} finally { ${prefix}yield* f(); } }`,
                "yield* f();",
                "FINALLY02",
                message,
            );
        }
    }
});
