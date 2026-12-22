import assert from "node:assert/strict";
import { posix } from "node:path";
import ts from "typescript";

// Delete a caller as soon as it reads typed productions. Never add a caller.
const projections = new Set([
    "binding/binding-rows.ts", "binding/links.ts", "binding/locals.ts", "binding/resolve-names.ts",
    "binding/scopes.ts", "binding/type-order.ts",
    "check/access.ts", "check/application.ts", "check/arithmetic.ts", "check/bodies.ts", "check/body-data.ts",
    "check/calls.ts", "check/captures.ts", "check/closures.ts", "check/collections.ts", "check/conditions.ts",
    "check/contexts.ts", "check/control.ts", "check/effects.ts", "check/expressions.ts", "check/external.ts",
    "check/failures.ts", "check/fragments.ts", "check/grants.ts", "check/guards.ts", "check/handlers.ts",
    "check/header-uses.ts", "check/inference.ts", "check/initialization.ts", "check/inputs.ts",
    "check/invocation.ts", "check/literals.ts", "check/loan-sources.ts", "check/loans.ts", "check/locals.ts",
    "check/loops.ts", "check/members.ts", "check/module-constants.ts", "check/preparation.ts",
    "check/receiver.ts", "check/refinement.ts", "check/release-profile.ts", "check/release.ts",
    "check/resources.ts", "check/retention.ts", "check/scope-exits.ts", "check/selection.ts",
    "check/specialize.ts", "check/statements.ts", "check/static-inputs.ts", "check/transport.ts",
    "check/witnesses.ts",
    "checked/call-operations.ts", "checked/declarations.ts", "checked/exits.ts", "checked/finalize.ts",
    "checked/member-operations.ts", "checked/observations.ts", "checked/operation-targets.ts",
    "checked/operations.ts", "checked/source.ts", "checked/type-observations.ts", "checked/use-fields.ts",
    "checked/use-kinds.ts", "checked/use-targets.ts", "checked/use-values.ts", "checked/use.ts",
    "evaluate/cleanup.ts", "evaluate/constants.ts", "evaluate/continuations.ts", "evaluate/eligibility.ts",
    "evaluate/execute.ts", "evaluate/frame.ts", "evaluate/functions.ts", "evaluate/slots.ts",
    "signatures/annotations.ts", "signatures/capabilities.ts", "signatures/contracts.ts",
    "signatures/external.ts", "signatures/headers.ts", "signatures/inputs.ts", "signatures/interfaces.ts",
    "signatures/kinds.ts", "signatures/origin-paths.ts", "signatures/origins.ts", "signatures/static.ts",
    "signatures/storage.ts", "signatures/threads.ts", "signatures/type-syntax.ts",
]);

export function checkLegacyImports(files: Map<string, string>): void {
    const unused = new Set(projections);
    for (const [file, source] of files) {
        if (!source.includes("legacy")) continue;
        const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
        for (const declaration of tree.statements) {
            if (!ts.isImportDeclaration(declaration) && !ts.isExportDeclaration(declaration)) continue;
            const target = declaration.moduleSpecifier;
            if (!target || !ts.isStringLiteral(target)) continue;
            const path = posix.join(posix.dirname(file), target.text);
            if (path !== "syntax/legacy.js") continue;
            assert.ok(projections.has(file), file + " must use the typed syntax tree");
            unused.delete(file);
        }
    }
    assert.deepEqual([...unused], [], "Remove unused legacy syntax exceptions " + [...unused].join(", "));
}
