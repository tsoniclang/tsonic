import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import * as host from "@tsonic/host";
import { frontendEntries } from "@tsonic/host/build";

function declarations(file) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    return source.statements.filter(node => node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
}

function publicType(type) {
    const names = new Map([
        ["uint32", "number"],
        ["float64", "number"],
        ["ByteWidth", "bigint"],
        ["InputBytes", "Uint8Array"],
        ["ActualText", "string"],
        ["ExpectedText", "string"],
        ["RefusalKind", '"budget" | "capacity"'],
        ["CollectingState", '"open" | "complete" | "stopped"'],
    ]);
    return type
        .getText()
        .replace(/(?:mut|owned)<(\w+)>/g, "$1")
        .replace(/List<(\w+)>/g, "readonly $1[]")
        .replace(/\b\w+\b/g, name => names.get(name) ?? name);
}

function functions(file, render = publicType) {
    return new Map(
        declarations(file)
            .filter(ts.isFunctionDeclaration)
            .map(fn => [fn.name.text, [fn.parameters.map(p => [p.name.getText(), render(p.type)]), render(fn.type)]]),
    );
}

test("the portable entry matches the full engine contract, including private inspection projections", async () => {
    const written = functions("src/index.ts", type => type.getText());
    assert.deepEqual(
        written,
        functions("design/lld/index.ts", type => type.getText()),
    );
    assert.deepEqual([...written.keys()].sort(), (await frontendEntries()).sort());
});

test("the package declares the exact inputs and outputs of the portable entry", () => {
    const declared = functions("bootstrap/host.d.ts");
    const inspection = functions("bootstrap/inspection.d.ts");
    for (const name of ["createInspectionProject", "parseFile", "inspectProject"]) {
        declared.set(name, inspection.get(name));
    }
    const exposed = new Map([...functions("src/index.ts")].filter(([name]) => Object.hasOwn(host, name)));
    // The adapter owns the opaque Inspection handle and all queries on it.
    for (const [name, signature] of exposed) {
        if (name === "parseFile" || name === "inspectProject") {
            assert.equal(signature[1], "InspectionView");
            signature[1] = "Inspection";
        }
    }
    assert.deepEqual(declared, exposed);
});

test("the declared fields match the public rows", () => {
    const fields = row =>
        row.members
            .filter(m => ts.isPropertySignature(m) || ts.isPropertyDeclaration(m))
            .map(field => [field.name.text, publicType(field.type)]);
    const declared = new Map(
        declarations("bootstrap/host.d.ts")
            .filter(ts.isInterfaceDeclaration)
            .map(row => [row.name.text, fields(row)]),
    );
    const rows = ["issue", "limit", "diagnostic", "program", "wanted"].flatMap(name =>
        declarations("src/public/" + name + ".ts"),
    );
    const written = new Map(rows.filter(ts.isClassDeclaration).map(row => [row.name.text, fields(row)]));
    assert.deepEqual(declared, written);
});

// The number of the first error of TypeScript for one statement of a client, or null.
function refusals(statements) {
    const options = {
        strict: true,
        noEmit: true,
        types: [],
        module: ts.ModuleKind.NodeNext,
        target: ts.ScriptTarget.ES2024,
        lib: ["lib.es2024.d.ts"],
    };
    const host = ts.createCompilerHost(options),
        read = host.readFile;
    const clients = new Map(statements.map((line, i) => [resolve("test/public/client-" + i + ".mts"), line]));
    host.readFile = file => clients.get(file) ?? read(file);
    const program = ts.createProgram([...clients.keys()], options, host);
    return [...clients.keys()].map(
        file => ts.getPreEmitDiagnostics(program, program.getSourceFile(file))[0]?.code ?? null,
    );
}

test("the declarations refuse a wrong caller", () => {
    const api = 'import * as api from "@tsonic/host"; ';
    assert.deepEqual(
        refusals([
            api +
                "declare const p: api.SourceProject; const r = api.checkSource(p); if (r.assembly) api.programEntries(r.assembly.program);",
            api + "declare const p: api.Program; api.checkSource(p);",
            api + "api.checkSource();",
            api + "api.programModules({});",
            'import { References } from "@tsonic/host/dist/checked/references.js";',
            api + 'const view = api.parseFile("lib.ts", new Uint8Array()); api.files(view);',
            api + 'const view = api.parseFile("lib.ts", new Uint8Array()); api.inspectionFiles(view);',
            api + "declare const p: api.SourceProject; api.files(p);",
        ]),
        [null, 2345, 2554, 2345, 2307, null, 2339, 2345],
    );
});
