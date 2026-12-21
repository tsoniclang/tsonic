import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const modules: [string, readonly string[]][] = [
    ["index.ts", ["./checked/exits.js", "./model/operators.js", "./model/core.js", "./check/session.js", "./check/operations.js", "./checked/outcome.js", "./checked/program.js",
        "./checked/observations.js", "./checked/references.js", "./checked/source.js", "./model/admission.js",
        "./model/issues.js", "./model/limits.js", "./model/project.js", "./model/span.js", "./model/token.js",
        "./project/input-data.js", "./syntax/tree.js", "./types/formation.js"]],
    ["binding/closure.ts", ["../model/core.js", "../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "../platform/uint32-vector.js", "../project/input.js", "../syntax/declarations.js", "../syntax/tree.js", "./paths.js"]],
    ["binding/components.ts", ["../platform/core.js", "../platform/list.js", "../platform/uint32-vector.js", "./closure.js"]],
    ["binding/links.ts", ["../model/core.js", "../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "../platform/pair-index.js", "../platform/uint32-vector.js", "../syntax/tree.js", "./closure.js", "./components.js"]],
    ["binding/paths.ts", ["../model/core.js", "../model/admission.js", "../model/ids.js", "../model/order.js", "../model/project.js",
        "../platform/core.js", "../platform/list.js", "../platform/text.js", "../platform/uint32-vector.js",
        "../platform/unicode.js", "../project/input.js", "./modules.js"]],
    ["binding/modules.ts", ["../model/admission.js", "../model/ids.js", "../model/project.js", "../platform/core.js",
        "../platform/uint32-vector.js", "../project/input.js"]],
    ["binding/type-order.ts", ["../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "../platform/uint32-vector.js", "../syntax/tree.js", "./scopes.js"]],
    ["binding/locals.ts", ["../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "./scopes.js", "../platform/uint32-vector.js", "../syntax/tree.js"]],
    ["binding/scopes.ts", ["../model/operators.js", "../platform/list.js", "./locals.js", "../model/core.js", "./closure.js", "./links.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/pair-index.js", "../platform/uint32-vector.js", "../syntax/tree.js"]],
    ["check/application.ts", ["../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../model/span.js",
        "../platform/core.js", "../signatures/headers.js", "../syntax/tree.js"]],
    ["check/control.ts", ["../model/ids.js", "../platform/core.js", "../platform/list.js", "../syntax/tree.js", "./operations.js"]],
    ["check/refinement.ts", ["../types/patterns.js", "./locals.js", "../model/span.js", "../platform/pair-index.js", "../model/ids.js", "../model/issues.js", "../platform/core.js", "../syntax/tree.js",
        "../types/formation.js", "./contexts.js", "./initialization.js", "./operations.js"]],
    ["check/instances.ts", ["../model/ids.js", "../model/issues.js", "../model/order.js", "../model/span.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "../platform/uint32-vector.js", "../types/formation.js", "../types/substitution.js"]],
    ["check/specialize.ts", ["./collections.js", "./preparation.js", "../model/operators.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../signatures/contracts.js", "../signatures/headers.js", "../syntax/tree.js", "../types/formation.js", "../types/patterns.js",
        "./contexts.js", "./instances.js", "./operations.js"]],
    ["check/effects.ts", ["../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "../syntax/tree.js", "../types/formation.js", "./contexts.js", "./dependencies.js", "./inference.js",
        "./initialization.js", "./operations.js", "./places.js", "./selection.js"]],
    ["check/dependencies.ts", ["../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js"]],
    ["check/module-constants.ts", ["./indexing.js", "../binding/scopes.js", "../evaluate/constants.js", "../model/ids.js", "../model/issues.js",
        "../model/operators.js", "./preparation.js", "../platform/core.js", "../platform/list.js",
        "../signatures/headers.js", "../syntax/tree.js", "../types/relations.js", "./arithmetic.js", "./contexts.js",
        "./expressions.js", "./initialization.js", "./locals.js", "./operations.js"]],
    ["check/preparation.ts", ["../signatures/contracts.js", "../signatures/inputs.js", "../evaluate/constants.js", "./instances.js", "./operations.js", "../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "../syntax/tree.js"]],
    ["evaluate/execute.ts", ["../check/instances.js", "../check/contexts.js", "../model/ids.js", "../model/issues.js", "../model/limits.js",
        "../platform/core.js", "../platform/list.js", "../platform/pair-index.js", "../syntax/tree.js", "../types/value.js"]],
    ["signatures/static.ts", ["../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../syntax/tree.js", "../types/formation.js", "../types/literals.js", "../types/numbers.js", "../types/value.js"]],
    ["check/static-inputs.ts", ["../signatures/inputs.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../signatures/headers.js", "../syntax/tree.js", "./contexts.js", "./locals.js"]],
    ["signatures/inputs.ts", ["../binding/links.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "../syntax/tree.js"]],
    ["check/indexing.ts", ["../binding/scopes.js", "../evaluate/constants.js", "../model/ids.js", "../model/issues.js",
        "../platform/core.js", "../signatures/headers.js", "../syntax/tree.js", "../types/formation.js", "../types/relations.js",
        "./contexts.js", "./instances.js", "./locals.js", "./members.js", "./operations.js"]],
    ["check/loops.ts", ["../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "../signatures/headers.js", "../binding/scopes.js", "../syntax/tree.js", "./control.js", "./contexts.js",
        "./expressions.js", "./initialization.js", "./locals.js", "./refinement.js"]],
    ["check/bodies.ts", ["./closures.js", "./indexing.js", "../signatures/interfaces.js", "./static-inputs.js", "../evaluate/constants.js", "./arithmetic.js", "./preparation.js", "./module-constants.js", "../model/ids.js", "./loops.js", "./operations.js", "./specialize.js", "./refinement.js", "./control.js", "./locals.js", "./initialization.js", "../platform/list.js", "../binding/scopes.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../signatures/headers.js", "../syntax/tree.js", "./expressions.js", "./contexts.js"]],
    ["check/access.ts", ["../platform/pair-index.js", "../types/relations.js", "./places.js", "./initialization.js", "./contexts.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/list.js", "../signatures/headers.js", "../syntax/tree.js", "./members.js", "./operations.js"]],
    ["check/arithmetic.ts", ["../binding/links.js", "../binding/scopes.js", "../signatures/headers.js", "../types/relations.js", "./literals.js", "./selection.js",
        "./contexts.js", "../evaluate/constants.js", "../types/numbers.js", "../model/core.js", "../model/ids.js", "../model/issues.js", "../model/operators.js",
        "../platform/core.js", "../syntax/tree.js", "../types/formation.js", "./operations.js"]],
    ["check/inference.ts", ["./static-inputs.js", "./locals.js", "../signatures/static.js", "../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/choice.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "../signatures/contracts.js", "../signatures/headers.js", "../syntax/tree.js",
        "../types/formation.js", "../types/substitution.js", "./contexts.js", "./literals.js", "./operations.js"]],
    ["check/selection.ts", ["./locals.js", "./inference.js", "../platform/list.js", "../platform/pair-index.js", "./operations.js", "../binding/links.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../signatures/headers.js", "../syntax/tree.js", "../types/formation.js",
        "../types/relations.js", "./contexts.js", "./literals.js"]],
    ["check/fragments.ts", ["../signatures/headers.js", "./operations.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js", "../platform/list.js", "../syntax/tree.js", "./contexts.js", "./places.js"]],
    ["check/collections.ts", ["../model/core.js", "../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js", "../signatures/headers.js",
        "../syntax/tree.js", "../types/formation.js", "../types/relations.js", "./contexts.js", "./literals.js", "./operations.js"]],
    ["check/calls.ts", ["./collections.js", "./fragments.js", "./locals.js", "../types/patterns.js", "./selection.js", "./contexts.js", "./literals.js", "../model/core.js", "../binding/links.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js",
        "../platform/core.js", "../signatures/headers.js", "../syntax/tree.js",
        "../types/formation.js", "../types/relations.js", "./operations.js"]],
    ["check/literals.ts", ["./closures.js", "./contexts.js", "../model/operators.js", "../model/core.js", "../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../platform/list.js", "../syntax/tree.js", "../types/formation.js", "../types/literals.js", "../types/numbers.js", "./operations.js"]],
    ["check/places.ts", ["../model/ids.js", "../platform/core.js", "../platform/list.js", "../platform/pair-index.js"]],
    ["check/initialization.ts", ["./fragments.js", "./dependencies.js", "./places.js", "./operations.js", "../types/formation.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../model/span.js",
        "../platform/core.js", "../platform/list.js", "../platform/pair-index.js", "../syntax/tree.js"]],
    ["check/members.ts", ["../platform/pair-index.js", "./selection.js", "./contexts.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "./initialization.js", "../signatures/headers.js", "../syntax/tree.js", "../types/relations.js", "./operations.js"]],
    ["check/locals.ts", ["./contexts.js", "../evaluate/constants.js", "../model/ids.js", "../model/issues.js", "../platform/core.js", "./initialization.js",
        "../signatures/headers.js", "../syntax/tree.js", "../types/formation.js", "../types/relations.js", "./operations.js"]],
    ["check/closures.ts", ["../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "../signatures/headers.js", "../syntax/tree.js", "../types/formation.js", "./contexts.js", "./operations.js"]],
    ["check/expressions.ts", ["./closures.js", "../platform/pair-index.js", "./indexing.js", "./static-inputs.js", "./effects.js", "./selection.js", "../types/patterns.js", "./refinement.js", "../syntax/events.js", "./contexts.js", "./access.js", "./locals.js", "./members.js", "../model/operators.js", "./arithmetic.js", "./literals.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/list.js", "../signatures/headers.js", "../syntax/tree.js", "../types/formation.js",
        "../types/relations.js", "./calls.js", "./operations.js"]],
    ["check/operations.ts", ["../platform/pair-index.js", "../platform/list.js", "../types/value.js", "../model/span.js", "./places.js", "../types/formation.js", "../model/operators.js", "../types/numbers.js", "../model/core.js", "../model/ids.js", "../platform/core.js"]],
    ["check/failures.ts", ["../evaluate/constants.js", "../model/ids.js", "../model/issues.js", "../model/operators.js", "../model/span.js", "../platform/core.js", "../platform/list.js",
        "../platform/pair-index.js", "../platform/wide.js", "../syntax/tree.js", "../types/formation.js", "../types/numbers.js", "./contexts.js", "./operations.js"]],
    ["check/contexts.ts", ["./failures.js", "../binding/scopes.js", "../model/issues.js", "./preparation.js", "./instances.js", "../platform/pair-index.js", "../types/substitution.js", "../model/ids.js", "../platform/core.js", "../platform/list.js",
        "../platform/uint32-vector.js", "../syntax/tree.js", "./operations.js"]],
    ["check/session.ts", ["../binding/closure.js", "../binding/modules.js", "../binding/paths.js", "../binding/scopes.js",
        "../checked/finalize.js", "../checked/outcome.js", "../model/admission.js", "../model/ids.js", "../model/issues.js",
        "../platform/choice.js", "../platform/uint32-vector.js", "../project/input.js", "../project/input-data.js",
        "../signatures/headers.js", "./application.js", "./bodies.js"]],
    ["checked/data.ts", ["../platform/core.js", "../binding/scopes.js", "../check/contexts.js", "../model/ids.js",
        "../platform/choice.js", "../platform/uint32-vector.js", "../signatures/headers.js",
        "../syntax/tree.js", "./references.js"]],
    ["checked/declarations.ts", ["../binding/scopes.js", "../check/contexts.js", "../model/ids.js", "../platform/core.js",
        "../signatures/headers.js", "../syntax/tree.js"]],
    ["checked/exits.ts", ["../binding/scopes.js", "../check/contexts.js", "../check/control.js", "../check/operations.js",
        "../platform/core.js", "../platform/list.js", "../syntax/tree.js", "./data.js", "./references.js"]],
    ["checked/finalize.ts", ["./exits.js", "./operations.js", "./declarations.js",
        "../binding/closure.js", "../binding/scopes.js", "../check/contexts.js", "../model/ids.js",
        "../platform/choice.js", "../platform/core.js", "../platform/uint32-vector.js",
        "../signatures/headers.js", "./data.js", "./program.js"]],
    ["checked/operations.ts", ["./exits.js", "../platform/list.js", "../binding/scopes.js", "../check/arithmetic.js", "../check/contexts.js", "../model/ids.js",
        "../platform/core.js", "../signatures/headers.js", "../syntax/events.js", "../syntax/tree.js", "./declarations.js"]],
    ["checked/observations.ts", ["../types/value.js", "../types/numbers.js", "../check/contexts.js", "../model/operators.js", "../model/core.js", "../binding/links.js", "../check/operations.js", "../model/ids.js", "../platform/core.js",
        "../types/formation.js", "./data.js", "./references.js"]],
    ["checked/outcome.ts", ["../model/admission.js", "../model/issues.js", "../model/limits.js",
        "../platform/choice.js", "../platform/core.js", "./program.js"]],
    ["checked/program.ts", ["./exits.js", "../model/ids.js", "./data.js", "./observations.js", "./references.js", "./source.js"]],
    ["checked/references.ts", ["../platform/choice.js", "../platform/core.js", "../platform/identity.js"]],
    ["checked/source.ts", ["../model/ids.js", "../model/project.js", "../model/span.js", "../platform/core.js",
        "../syntax/tree.js", "./data.js", "./references.js"]],
    ["model/admission.ts", ["../platform/choice.js", "../platform/core.js", "../platform/input.js", "./limits.js", "./project.js"]],
    ["model/digits.ts", ["../platform/core.js"]],
    ["model/operators.ts", ["./core.js"]],
    ["model/core.ts", ["../platform/core.js", "../platform/list.js", "../platform/text-index.js"]],
    ["model/ids.ts", ["../platform/core.js"]],
    ["model/issues.ts", ["./operators.js", "./core.js", "../platform/core.js", "../platform/list.js", "./limits.js", "./order.js", "./project.js", "./span.js", "./token.js"]],
    ["model/limits.ts", ["../platform/core.js", "../platform/input.js", "./project.js", "./range.js", "./span.js"]],
    ["model/order.ts", ["../platform/core.js", "../platform/uint32-vector.js"]],
    ["model/project.ts", ["../platform/core.js", "../platform/text.js", "./ids.js"]],
    ["model/range.ts", ["../platform/core.js"]],
    ["model/span.ts", ["../platform/core.js", "./project.js", "./range.js"]],
    ["model/token.ts", []],
    ["model/source.ts", ["../platform/core.js", "../platform/text.js", "../platform/uint32-vector.js", "./range.js"]],
    ["platform/choice.ts", []],
    ["platform/wide.ts", ["./core.js"]],
    ["platform/core.ts", []],
    ["platform/identity.ts", ["./choice.js", "./core.js"]],
    ["platform/input.ts", ["./core.js"]],
    ["platform/list.ts", ["./core.js"]],
    ["platform/pair-index.ts", ["./core.js", "./uint32-vector.js"]],
    ["platform/text.ts", ["./core.js"]],
    ["platform/text-index.ts", ["./core.js"]],
    ["platform/unicode.ts", ["./core.js"]],
    ["platform/uint32-vector.ts", ["./core.js"]],
    ["project/input-data.ts", ["../model/project.js", "../platform/input.js"]],
    ["project/input.ts", ["../model/core.js", "../model/admission.js", "../model/ids.js", "../model/order.js", "../model/project.js",
        "../platform/core.js", "../platform/input.js", "../platform/list.js", "../platform/text.js", "./input-data.js"]],
    ["project/node.ts", ["node:fs", "../model/project.js", "../platform/choice.js", "../platform/core.js", "./input-data.js"]],
    ["signatures/kinds.ts", ["../model/core.js", "../platform/list.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/pair-index.js", "../syntax/tree.js", "../types/formation.js", "../types/literals.js"]],
    ["signatures/annotations.ts", ["../platform/list.js", "./static.js", "./kinds.js", "../platform/pair-index.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/uint32-vector.js", "../syntax/tree.js", "../types/formation.js", "../types/substitution.js"]],
    ["signatures/storage.ts", ["../types/substitution.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "../platform/uint32-vector.js", "../syntax/tree.js",
        "../types/formation.js", "./annotations.js"]],
    ["signatures/capabilities.ts", ["../model/core.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "../syntax/tree.js", "../types/formation.js",
        "../types/relations.js", "./annotations.js"]],
    ["signatures/contracts.ts", ["../types/patterns.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../model/span.js",
        "../platform/core.js", "../platform/list.js", "../platform/pair-index.js", "../syntax/tree.js",
        "../types/formation.js", "../types/relations.js", "../types/substitution.js", "./annotations.js"]],
    ["signatures/interfaces.ts", ["../platform/list.js", "../types/substitution.js", "./contracts.js", "../model/core.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/pair-index.js", "../syntax/tree.js", "../types/formation.js", "./annotations.js"]],
    ["signatures/headers.ts", ["./inputs.js", "../platform/list.js", "./contracts.js", "./interfaces.js", "./capabilities.js", "../types/substitution.js", "./storage.js", "../binding/type-order.js", "../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/pair-index.js", "../platform/uint32-vector.js", "../syntax/tree.js", "../types/formation.js", "./annotations.js"]],
    ["syntax/modules.ts", ["../model/issues.js", "../model/span.js", "../platform/core.js", "./events.js", "./grammar.js",
        "./scan.js", "./tree.js"]],
    ["syntax/declarations.ts", ["./modules.js", "../model/issues.js", "../model/project.js", "../model/span.js", "../platform/core.js",
        "./events.js", "./grammar.js", "./scan.js", "./statements.js", "./tree.js", "./types.js"]],
    ["syntax/statements.ts", ["../model/token.js", "../platform/list.js", "./types.js", "../model/issues.js", "../platform/core.js", "./events.js",
        "./expressions.js", "./grammar.js", "./scan.js"]],
    ["syntax/expressions.ts", ["../model/issues.js", "../model/token.js", "../platform/core.js",
        "../platform/list.js", "./events.js", "./grammar.js", "./scan.js", "./types.js"]],
    ["syntax/grammar.ts", ["../model/issues.js", "../model/token.js", "../platform/core.js", "./events.js", "./scan.js"]],
    ["syntax/types.ts", ["../model/issues.js", "../platform/core.js", "../platform/list.js",
        "./events.js", "./grammar.js", "./scan.js"]],
    ["syntax/events.ts", ["../model/token.js", "../model/operators.js", "../model/span.js", "../platform/core.js", "../platform/list.js"]],
    ["syntax/characters.ts", ["../platform/core.js", "../platform/unicode.js"]],
    ["syntax/escapes.ts", ["../model/digits.js", "../model/source.js", "../platform/core.js", "../platform/text.js",
        "../platform/unicode.js", "./characters.js"]],
    ["syntax/numbers.ts", ["../model/digits.js", "../model/source.js", "../platform/core.js", "../platform/text.js", "./characters.js"]],
    ["syntax/punctuation.ts", ["../model/source.js", "../model/token.js", "../platform/core.js", "../platform/text.js"]],
    ["syntax/scan.ts", ["../platform/list.js", "../model/issues.js", "../model/limits.js", "../model/project.js", "../model/source.js", "../model/span.js",
        "../model/token.js", "../platform/core.js", "../platform/text.js", "./characters.js", "./escapes.js",
        "./numbers.js", "./punctuation.js"]],
    ["syntax/tree.ts", ["../model/ids.js", "../model/issues.js", "../model/project.js", "../model/source.js",
        "../model/span.js", "../platform/core.js", "../platform/list.js", "../platform/text-index.js",
        "../platform/uint32-vector.js", "./events.js"]],
    ["types/relations.ts", ["../model/core.js", "../model/ids.js", "../model/issues.js", "../model/span.js",
        "../platform/core.js", "./formation.js"]],
    ["types/substitution.ts", ["../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "./formation.js"]],
    ["types/literals.ts", ["../model/digits.js", "../model/span.js", "../platform/core.js", "../platform/wide.js", "../platform/text.js"]],
    ["platform/ieee.ts", ["./core.js", "./wide.js"]],
    ["types/value.ts", ["../model/core.js", "./numbers.js"]],
    ["evaluate/constants.ts", ["../check/preparation.js", "../check/instances.js", "./execute.js", "../model/limits.js", "../model/operators.js", "../types/value.js", "../model/span.js", "../check/contexts.js", "../check/operations.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/ieee.js", "../platform/list.js", "../platform/pair-index.js", "../syntax/tree.js",
        "../types/arithmetic.js", "../types/formation.js", "../types/numbers.js"]],
    ["types/arithmetic.ts", ["../model/core.js", "../model/operators.js", "../platform/core.js", "../platform/ieee.js",
        "../platform/wide.js", "./literals.js", "./numbers.js"]],
    ["types/numbers.ts", ["../model/core.js", "../platform/core.js", "../platform/wide.js", "./literals.js"]],
    ["types/patterns.ts", ["../model/ids.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../platform/list.js", "../platform/pair-index.js", "./formation.js"]],
    ["types/formation.ts", ["./value.js", "../model/core.js", "../model/ids.js", "../model/issues.js", "../model/order.js", "../model/span.js",
        "../platform/core.js", "../platform/list.js",
        "../platform/pair-index.js", "../platform/uint32-vector.js"]],
];
const inputs = new Map(modules);

function dependencies(file: string, source: string): string[] {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    const imports = new Set<string>();
    function collect(node: ts.Node): void {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            const path = node.moduleSpecifier;
            if (path === undefined) return;
            if (!ts.isStringLiteral(path)) assert.fail(file + ": expected a module path");
            imports.add(path.text);
        }
        if (ts.isImportTypeNode(node) || ts.isImportEqualsDeclaration(node)
            || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
                || (ts.isIdentifier(node.expression) && node.expression.text === "require")))) {
            assert.fail(file + ": only static ESM edges are allowed");
        }
        ts.forEachChild(node, collect);
    }
    collect(tree);
    return [...imports].sort();
}

test("every input is accounted for and only the disk adapter can use file services", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8", withFileTypes: true })
        .filter(entry => !entry.isDirectory())
        .map(entry => relative("src", join(entry.parentPath, entry.name)).replaceAll(sep, "/"));
    assert.equal(inputs.size, modules.length);
    assert.deepEqual(files.sort(), [...inputs.keys()].sort());
    for (const [file, expected] of inputs) {
        const source = readFileSync("src/" + file, "utf8");
        const actual = dependencies(file, source);
        assert.deepEqual(actual, [...expected].sort(), file);
        for (const edge of actual) {
            if (file === "project/node.ts" && edge === "node:fs") continue;
            assert.ok(/^\.\.?\//.test(edge) && edge.endsWith(".js"), file + ": " + edge);
            const target = join(file, "..", edge.slice(0, -3) + ".ts").replaceAll(sep, "/");
            assert.equal(inputs.has(target) && target !== "project/node.ts", true, file + ": " + target);
        }
    }
});

test("the inventory sees type edges and re-exports, and refuses dynamic loading", () => {
    const sample = 'import type { Node } from "checker"; export { readFile } from "node:fs";';
    assert.deepEqual(dependencies("sample.ts", sample), ["checker", "node:fs"]);
    for (const statement of [
        'type Node = import("checker").Node;',
        'import checker = require("checker");',
        'const checker = require("checker");',
        'const checker = import(moduleName);',
    ]) assert.throws(() => dependencies("sample.ts", statement), /static ESM/);
});

test("only the checked source contract is exported", async () => {
    const contract = await import("@tsonic/host");
    assert.deepEqual(Object.keys(contract).sort(), [
        "Accepted", "EvaluationLimits", "Invalid", "Limited", "ModuleKey", "ModuleMapping", "ProjectLimits", "ProjectRoot",
        "Rejected", "SourceInput", "SourceProject", "checkSource",
    ]);
    for (const specifier of ["@tsonic/host/dist/model/source.js", "@tsonic/host/dist/project/node.js",
        "@tsonic/host/dist/checked/program.js", "@tsonic/host/package.json"]) {
        assert.throws(() => import.meta.resolve(specifier), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
    }
});
