import assert from "node:assert/strict";
import { Background } from "../go/context.js";
import { Node_Text } from "../internal/ast/ast.js";
import { Node_ForEachChild, Node_Name } from "../internal/ast/spine.js";
import { Diagnostic_String } from "../internal/ast/diagnostic.js";
import { KindIdentifier, KindPropertyAccessExpression } from "../internal/ast/generated/kinds.js";
import { LibPath, WrapFS } from "../internal/bundled/bundled.js";
import { NewCompilerHost } from "../internal/compiler/host.js";
import { NewProgram, Program_GetSemanticDiagnostics, Program_GetSourceFile } from "../internal/compiler/program.js";
import { GetParsedCommandLineOfConfigFile } from "../internal/tsoptions/tsconfigparsing.js";
import { FromMap } from "../internal/vfs/vfstest/vfstest.js";
export function requireApplicableCallInfo(evidence) {
    assert.ok(evidence?.kind === "applicable", "The original valid call requires an actual applicable checker candidate.");
    return evidence;
}
export function propertyRows(shape, type) {
    const selected = shape.getStructuredInventory(type, () => null);
    assert.equal(selected.kind, "complete", "An actual property query has its owning checker.");
    const inventory = selected.value.properties;
    const rows = [];
    while (true) {
        const row = inventory.next();
        assert.equal(row.kind, "complete");
        if (row.value === null)
            return rows;
        rows.push(row.value);
    }
}
export function aliasApplication(shape, type) {
    const result = shape.acquireTypeAliasApplication(type, () => null);
    assert.notEqual(result.kind, "refused");
    return result.kind === "complete" ? result.value : undefined;
}
export function propertyAccess(checker, node) {
    const result = checker.acquireResolvedPropertyAccess(node, () => null);
    assert.notEqual(result.kind, "refused");
    return result.kind === "complete" ? result.value : undefined;
}
export function objectElement(checker, node) {
    const result = checker.acquireResolvedObjectLiteralElement(node, () => null);
    assert.notEqual(result.kind, "refused");
    return result.kind === "complete" ? result.value : undefined;
}
export function elementAccess(checker, node) {
    const result = checker.acquireResolvedElementAccess(node, () => null);
    assert.notEqual(result.kind, "refused");
    return result.kind === "complete" ? result.value : undefined;
}
export function createProgram(sourceText, settings = {}) {
    const fileName = settings.fileName ?? "index.ts";
    const sourcePath = `/src/${fileName}`;
    let fs = FromMap(new Map([
        [sourcePath, sourceText],
        ["/src/tsconfig.json", JSON.stringify({
                compilerOptions: {
                    noLib: settings.noLib ?? true,
                    module: "esnext",
                    moduleResolution: "bundler",
                    strict: true,
                    ...(settings.target === undefined ? {} : { target: settings.target }),
                    ...(settings.checkJs === true ? { allowJs: true, checkJs: true, noEmit: true } : {}),
                },
                files: [fileName],
            })],
    ]), false);
    fs = WrapFS(fs);
    const host = NewCompilerHost("/src", fs, LibPath(), undefined, undefined);
    const [parsed, configErrors] = GetParsedCommandLineOfConfigFile("/src/tsconfig.json", {}, undefined, host, undefined);
    assert.equal((configErrors ?? []).length, 0);
    const options = {
        Config: parsed,
        Host: host,
    };
    const program = NewProgram(options);
    const index = Program_GetSourceFile(program, sourcePath);
    assert.ok(index !== undefined, `Expected source file ${sourcePath}.`);
    return { program, index };
}
export function assertCleanSemanticDiagnostics(program, sourceFile) {
    const diagnostics = Program_GetSemanticDiagnostics(program, Background(), sourceFile);
    assert.equal(diagnostics.length, 0, diagnostics.map(Diagnostic_String).join("\n"));
}
export function findIdentifierByText(root, text, predicate) {
    let found;
    visitNodes(root, (node) => {
        if (found === undefined && node?.Kind === KindIdentifier && Node_Text(node) === text && predicate(node)) {
            found = node;
        }
    });
    assert.ok(found !== undefined, `Expected identifier ${text}.`);
    return found;
}
export function findFirstNodeByKind(root, kind) {
    let found;
    visitNodes(root, (node) => {
        if (found === undefined && node?.Kind === kind) {
            found = node;
        }
    });
    assert.ok(found !== undefined, `Expected node kind ${kind}.`);
    return found;
}
export function findNodesByKind(root, kind) {
    const found = [];
    visitNodes(root, (node) => {
        if (node?.Kind === kind) {
            found.push(node);
        }
    });
    return found;
}
export function findPropertyAccessByName(root, name, predicate) {
    let found;
    visitNodes(root, (node) => {
        if (found === undefined
            && node?.Kind === KindPropertyAccessExpression
            && Node_Text(Node_Name(node)) === name
            && predicate(node)) {
            found = node;
        }
    });
    assert.ok(found !== undefined, `Expected property access ${name}.`);
    return found;
}
function visitNodes(root, visit) {
    if (root === undefined) {
        return;
    }
    visit(root);
    Node_ForEachChild(root, (child) => {
        visitNodes(child, visit);
        return false;
    });
}
//# sourceMappingURL=type-checker-test-support.js.map