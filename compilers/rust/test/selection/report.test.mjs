import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { sourceProject } from "../support/adapter.mjs";

const kinds = [
    "NotFound",
    "NotDirectory",
    "PermissionDenied",
    "AlreadyExists",
    "IsDirectory",
    "DirectoryNotEmpty",
    "InvalidInput",
    "ReadOnlyFilesystem",
    "CrossesDevices",
    "TooManyLinks",
    "Busy",
    "NameTooLong",
    "NoSpace",
    "TooManyOpenFiles",
    "SystemFileLimit",
    "NoBuffers",
    "OutOfMemory",
    "FamilyUnsupported",
    "AddressUnavailable",
    "ConnectionRefused",
    "WouldBlock",
    "BrokenPipe",
    "Other",
];

function emit(names, code = "null | string | int32") {
    const p = sourceProject(false);
    const input = 'export function fail(): never { throw new Error("test"); }';
    const source = `
        ${names.map(name => "export class " + name + " implements Copy {}").join("\n")}
        export type Kind = ${names.join(" | ")};
        export class Detail implements Copy {
            readonly kind: Kind;
            readonly nativeCode: ${code};
            constructor(kind: Kind, code: ${code}) { this.kind = kind; this.nativeCode = code; }
        }
        export class Report {
            readonly text: string;
            readonly place: string;
            offered: boolean;
            readonly detail: Detail | null;
            constructor(text: string, site: string, detail: Detail | null) {
                this.text = text;
                this.place = site;
                this.offered = false;
                this.detail = detail;
            }
        }
        export function renamedFactory(text: string, place: string, value: Detail | null): Report {
            return new Report(text, place, value);
        }`;
    api.addModule(p, "app", "main.ts", Buffer.from(input));
    api.addRoot(p, "app", "main.ts");
    api.addModule(p, "fixture", "report.ts", Buffer.from(source));
    api.addProvider(p, "fixture", "report.ts");
    const checked = api.checkSource(p);
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectReport(options, "fixture", "report.ts", "renamedFactory");
    api.selectEntry(options, 0);
    return api.emitRust(checked.program, options);
}

test("host failure borrows the selected report and maps each nominal case by identity", () => {
    const { project, diagnostic } = emit(kinds.toReversed());
    assert.equal(diagnostic, null);
    const runtime = project.files.find(f => f.path === "fault.rs").text;
    const types = project.files.find(f => f.path === "tsonic_types.rs").text;
    const imports = [...types.matchAll(/pub use tsonic_runtime::fault::([A-Za-z_][A-Za-z0-9_]*);/g)];
    assert.ok(imports.some(([, name]) => name === "Report"));
    assert.ok(imports.some(([, name]) => name === "Detail"));
    const modules = project.files.filter(f => f.path.endsWith(".rs") && f.path !== "fault.rs");
    for (const [, name] of imports) {
        for (const file of modules) {
            assert.ok(!file.text.includes("impl crate::tsonic_types::" + name + " {"), file.path);
        }
    }
    for (const kind of kinds) {
        assert.ok(runtime.includes('=> "' + kind + '"'));
    }
    assert.match(runtime, /NativeCode::Text\(value\.as_str\(\)\)/);
    assert.match(runtime, /NativeCode::Number\(\*value\)/);
    assert.match(runtime, /None => NativeCode::Absent/);
    assert.match(runtime, /let detail = self\.field3\.as_ref\(\)\?/);
    assert.doesNotMatch(runtime, /fn status\(/);
});

test("host failure refuses incomplete kinds and a different native code domain", () => {
    assert.equal(emit(kinds.slice(1)).diagnostic.code, "RUST_LINK");
    assert.equal(emit(kinds, "null | string | uint32").diagnostic.code, "RUST_LINK");
});
