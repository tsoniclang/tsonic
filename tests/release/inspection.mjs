// Run in a client with all four compiler packages installed. Use only their public names.
import assert from "node:assert/strict";
import { test } from "node:test";

function read(answer) {
    assert.equal(answer.kind, "Value");
    return answer.value;
}

function inspect(c, source) {
    const project = c.createInspectionProject(false);
    c.limitSource(project, 10, 1000000, 100000, 100);
    c.limitAnalysis(project, 128, 10000000, 1000);
    c.limitEvaluation(project, 10000, 128, 100000);
    c.beginAutoImports(project, "app", "tsonic.json", 0, 8);
    c.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    c.addModule(project, "app", "entry.ts", Buffer.from(source));
    c.addRoot(project, "app", "entry.ts");
    return c.inspectProject(project);
}

function fileOf(c, view) {
    return c.files(view).find(file => read(c.fileInfo(view, file)).instance === "app");
}

function allNodes(c, view, file) {
    const pending = [read(c.rootNode(view, file))];
    for (const node of pending) {
        for (const child of read(c.children(view, node))) {
            pending.push(child.node);
        }
    }
    return pending;
}

const answers = [];
for (const name of ["@tsonic/javascript", "@tsonic/csharp", "@tsonic/rust", "@tsonic/mojo"]) {
    test(name + " distinguishes a generic base from its selected scalar", async () => {
        const c = await import(name);
        const view = inspect(
            c,
            `
            import { base } from "lang:comptime";
            type Small = base<uint8 | uint16>;
            function widen<K extends Small>(k: K): uint32 { return uint32(base(k)); }
            export function run(): uint32 { return widen<uint16>(9); }
        `,
        );
        assert.equal(c.outcome(view).kind, "Checked");
        const call = allNodes(c, view, fileOf(c, view)).find(node => {
            const info = read(c.nodeInfo(view, node));
            const site = info.site;
            return info.kind === "Call" && read(c.sourceText(view, site.file, site.start, site.end)) === "base(k)";
        });
        const [definition, selected] = read(c.contexts(view, call));
        const projected = read(c.typeInfo(view, read(c.expressionType(view, call, definition))));
        assert.equal(projected.kind, "base");
        assert.equal(projected.parts.count(), 1);
        assert.equal(read(c.printType(view, projected.parts[0])), "K");
        assert.equal(read(c.printType(view, read(c.expressionType(view, call, selected)))), "uint16");
    });
    test(name + " exposes the same inspection and isolates each check", async () => {
        const c = await import(name);
        assert.equal(c.inspectionType, undefined);
        assert.equal(c.inspectionMemberType, undefined);
        assert.equal(c.inspectionChecked, undefined);
        assert.equal(c.inspectionContexts, undefined);
        const parsed = c.parseFile("example.ts", Buffer.from('import { item } from "./\\u0061";'));
        const syntaxFile = read(c.files(parsed).at(0));
        const root = read(c.rootNode(parsed, syntaxFile));
        const list = read(c.children(parsed, root)).find(
            child => read(c.nodeInfo(parsed, child.node)).kind === "ModuleList",
        );
        const path = read(c.children(parsed, list.node)).find(child => child.role === "path");
        const info = read(c.nodeInfo(parsed, path.node));
        assert.equal(info.value, "./a");
        info.value = "changed";
        assert.equal(read(c.nodeInfo(parsed, path.node)).value, "./a");
        const source =
            "function id<T extends Copy>(x: T): T { return x; } export function f(): int32 { return id<int32>(42); }";
        const view = inspect(c, source);
        assert.equal(c.outcome(view).kind, "Checked");
        assert.equal(c.findings(view).length, 0);
        const file = fileOf(c, view);
        const nodes = allNodes(c, view, file);
        const call = nodes.find(node => read(c.nodeInfo(view, node)).kind === "Call");
        const context = read(c.contexts(view, call))[0];
        const type = read(c.expressionType(view, call, context));
        const binding = read(c.callInfo(view, call, context));
        assert.equal(read(c.declarationInfo(view, binding.declaration)).name, "id");
        assert.equal(read(c.printType(view, type)), "int32");
        assert.equal(read(c.signatureInfo(view, binding.signature)).result, type);
        assert.ok(binding.instance);
        const inside = nodes.find(node => read(c.contexts(view, node)).length === 2);
        assert.ok(inside);
        const closed = read(c.contexts(view, inside))[1];
        const description = read(c.contextInfo(view, closed));
        assert.equal(description.instance, binding.instance);
        assert.equal(description.actuals[0], type);
        description.actuals.length = 0;
        assert.equal(read(c.contextInfo(view, closed)).actuals[0], type);
        assert.equal(read(c.expressionType(view, inside, closed)), type);
        const applied = inspect(
            c,
            `
            class Box<T extends Copy>{
                value:T;
                constructor(x:T){this.value=x;}
                get():T{return this.value;}
            }
            export function get(x: Box<int32>):int32{return x.get();}
        `,
        );
        assert.equal(c.outcome(applied).kind, "Checked");
        const pending = allNodes(c, applied, fileOf(c, applied));
        const get = pending.find(node => read(c.nodeInfo(applied, node)).kind === "Call");
        const target = read(c.callInfo(applied, get, read(c.contexts(applied, get))[0]));
        const members = read(c.members(applied, target.receiver));
        const method = members.find(m => m.name === "get");
        assert.equal(read(c.printType(applied, method.type)), "() => int32");
        assert.equal(
            read(c.signatureInfo(applied, method.signatures[0])).result,
            members.find(m => m.name === "value").type,
        );
        assert.equal(c.members(view, target.receiver).kind, "InvalidQuery");
        const refined = inspect(
            c,
            `
            import { comptime, where } from "lang:comptime";
            function valid(low: int32, n: int32, high: int32): boolean { return low <= n && n <= high; }
            type Between<L extends comptime<int32>, H extends comptime<int32>> = int32 & where<valid, L, _, H>;
            export function run(): Between<1, 12> { return Between<1, 12>(5); }
        `,
        );
        assert.equal(c.outcome(refined).kind, "Checked");
        const conversion = allNodes(c, refined, fileOf(c, refined)).find(
            node => read(c.nodeInfo(refined, node)).kind === "Call",
        );
        const checkedType = read(c.expressionType(refined, conversion, read(c.contexts(refined, conversion))[0]));
        const scalar = read(c.typeInfo(refined, checkedType));
        assert.equal(scalar.kind, "refinement");
        assert.equal(read(c.printType(refined, scalar.base)), "int32");
        assert.equal(scalar.conditions.count(), 1);
        const condition = read(scalar.conditions.at(0));
        assert.equal(condition.name, "valid");
        assert.deepEqual(
            condition.inputs.map(input => read(c.printType(refined, input))),
            ["1", "12"],
        );
        assert.equal(c.typeInfo(view, scalar.base).kind, "InvalidQuery");
        const rejected = inspect(c, "export function f(n: int32): string { return n; }");
        assert.equal(c.outcome(rejected).kind, "Rejected");
        assert.equal(c.fileInfo(rejected, file).kind, "InvalidQuery");
        assert.equal(c.printType(rejected, type).kind, "InvalidQuery");
        assert.ok(read(c.tokens(rejected, fileOf(c, rejected))).length > 0);
        const first = c.findings(rejected)[0];
        const start = first.site.start;
        first.site.start = -1;
        assert.equal(c.findings(rejected)[0].site.start, start);
        const errors = c.findings(rejected).map(f => [f.code, f.message, f.site.line, f.site.start, f.site.end]);
        assert.ok(errors.length > 0);
        assert.equal(read(c.sourceText(view, file, 0, source.length)), source);
        const answer = [read(c.printSignature(view, binding.signature)), nodes.length, errors];
        if (answers.length) {
            assert.deepEqual(answer, answers[0]);
        }
        answers.push(answer);
    });
}
