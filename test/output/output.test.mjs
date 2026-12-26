import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";

function emit(text, application = false) {
    const source = api.createProject(application);
    api.addModule(source, "project", "main.ts", Buffer.from(text));
    api.addRoot(source, "project", "main.ts");
    const checked = api.checkSource(source);
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    if (!application) api.programEntries(checked.program).forEach((_, index) => api.selectEntry(options, index));
    return api.emitRust(checked.program, options);
}

test("application root and generated modules have one path each", () => {
    const { project, diagnostic } = emit("export function main(): void {}", true);
    assert.equal(diagnostic, null);
    assert.deepEqual(project.manifest.files, project.files.map(file => file.path));
    assert.equal(new Set(project.manifest.files).size, project.files.length);
    const root = project.files.find(file => file.path === "main.rs");
    assert.match(root.text, /tsonic_runtime::start::plain/);
    for (const file of project.files) if (file !== root) assert.ok(root.text.includes(JSON.stringify(file.path)));
});

test("integer arithmetic keeps wrapping semantics in debug builds", () => {
    const { project, diagnostic } = emit("export function plus(a: int32, b: int32): int32 { return a + b; }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].name, "plus");
    assert.ok(project.files.some(file => file.text.includes(".wrapping_add(")));
});

test("unsupported output returns only the refusal", () => {
    const { project, diagnostic } = emit("export function list(): int32[] { return [1, 2]; }");
    assert.equal(project, null);
    assert.equal(diagnostic.code, "RUST_UNSUPPORTED");
    assert.equal(diagnostic.site.source, "main.ts");
});

test("checked operations carry the source and propagate errors", () => {
    const { project, diagnostic } = emit("export function div(a: int32, b: int32): int32 { return checked(a / b); }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].fails, true);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /exact_divide\(.*main\.ts:1:\d+"\)\?/);
});

test("templates count and format parts without treating source braces as syntax", () => {
    const { project, diagnostic } = emit('export function label(n: int32): string { return `{count} ${n}`; }');
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /format_args!/);
    assert.match(code, /literal\("\{count\} "\)/);
});
