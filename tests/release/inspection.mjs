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

const answers = [];
for (const name of ["@tsonic/javascript", "@tsonic/csharp", "@tsonic/rust", "@tsonic/mojo"]) {
    test(name + " exposes the same inspection and isolates each check", async () => {
        const c = await import(name);
        assert.equal(c.inspectionType, undefined);
        assert.equal(c.inspectionContexts, undefined);
        const source =
            "function id<T extends Copy>(x: T): T { return x; } export function f(): int32 { return id<int32>(42); }";
        const view = inspect(c, source);
        assert.equal(c.outcome(view).kind, "Checked");
        assert.equal(c.findings(view).length, 0);
        const file = fileOf(c, view);
        const nodes = [read(c.rootNode(view, file))];
        for (const node of nodes) {
            for (const child of read(c.children(view, node))) {
                nodes.push(child.node);
            }
        }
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
        assert.equal(read(c.expressionType(view, inside, closed)), type);
        const rejected = inspect(c, "export function f(n: int32): string { return n; }");
        assert.equal(c.outcome(rejected).kind, "Rejected");
        assert.equal(c.fileInfo(rejected, file).kind, "InvalidQuery");
        assert.equal(c.printType(rejected, type).kind, "InvalidQuery");
        assert.ok(read(c.tokens(rejected, fileOf(c, rejected))).length > 0);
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
