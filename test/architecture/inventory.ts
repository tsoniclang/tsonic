// Independent inventory of the three roles in SELF-HOSTING.md.
export const host = [
    "platform/choice.ts", "platform/core.ts", "platform/defaults.ts", "platform/ieee.ts",
    "platform/identity.ts", "platform/input.ts", "platform/list.ts", "platform/names.ts", "platform/private.ts",
    "platform/strings.ts", "platform/unicode.ts", "platform/utf8.ts", "platform/vocabulary.ts",
    "platform/wide.ts", "platform/words.ts",
];
export const portable = [
    "index.ts",
    "base/arena.ts", "base/digits.ts", "base/id-list.ts", "base/id.ts", "base/ids.ts", "base/order.ts",
    "base/pair-index.ts", "base/range.ts", "base/stack.ts", "base/table.ts", "base/text-index.ts",
    "base/uint32-vector.ts",
    "binding/binding-rows.ts", "binding/links.ts", "binding/locals.ts", "binding/resolve-names.ts",
    "binding/scopes.ts", "binding/type-order.ts",
    "check/access.ts", "check/action-columns.ts", "check/action-kinds.ts", "check/application.ts",
    "check/argument-preview.ts", "check/arithmetic.ts", "check/bodies.ts", "check/body-data.ts",
    "check/body-mark.ts", "check/call-actions.ts", "check/call-targets.ts", "check/calls.ts",
    "check/captures.ts", "check/closures.ts", "check/collections.ts", "check/conditions.ts",
    "check/contexts.ts", "check/continuations.ts", "check/control.ts", "check/dependencies.ts",
    "check/effects.ts", "check/environment.ts", "check/expressions.ts", "check/external.ts",
    "check/failures.ts", "check/flow-actions.ts", "check/flow-facts.ts", "check/flow-journal.ts",
    "check/fragments.ts", "check/grants.ts", "check/guards.ts", "check/handlers.ts", "check/header-uses.ts",
    "check/indexing.ts", "check/inference.ts", "check/initialization.ts", "check/inputs.ts",
    "check/instances.ts", "check/interfaces.ts", "check/invocation.ts", "check/literals.ts",
    "check/loan-sources.ts", "check/loans.ts", "check/locals.ts", "check/loops.ts", "check/members.ts",
    "check/module-constants.ts", "check/operand-exits.ts", "check/operands.ts", "check/operations.ts",
    "check/places.ts", "check/position.ts", "check/preparation.ts", "check/receiver.ts", "check/refinement.ts",
    "check/release-profile.ts", "check/release.ts", "check/resources.ts", "check/retention.ts",
    "check/scope-exits.ts", "check/selection.ts", "check/session.ts", "check/sites.ts", "check/specialize.ts",
    "check/statements.ts", "check/static-inputs.ts", "check/storage-actions.ts", "check/transport.ts",
    "check/witnesses.ts",
    "checked/call-operations.ts", "checked/constant.ts", "checked/data.ts", "checked/declarations.ts",
    "checked/exits.ts", "checked/finalize.ts", "checked/interface-delivery.ts", "checked/member-operations.ts",
    "checked/observations.ts", "checked/operation-targets.ts", "checked/operations.ts", "checked/outcome.ts",
    "checked/program.ts", "checked/references.ts", "checked/source.ts", "checked/type-observations.ts",
    "checked/use-fields.ts", "checked/use-kinds.ts", "checked/use-targets.ts", "checked/use-values.ts",
    "checked/use.ts",
    "core/block.ts", "core/body.ts", "core/build.ts", "core/call.ts", "core/compute.ts", "core/constant.ts",
    "core/control.ts", "core/edge.ts", "core/key.ts", "core/marks.ts", "core/operation.ts", "core/origin.ts",
    "core/place.ts", "core/pool.ts", "core/release.ts", "core/run.ts", "core/slot.ts", "core/transfer.ts",
    "core/verified.ts",
    "diagnostics/admission.ts", "diagnostics/charge.ts", "diagnostics/codes.ts", "diagnostics/counter.ts",
    "diagnostics/detail.ts", "diagnostics/diagnostics.ts", "diagnostics/dimensions.ts",
    "diagnostics/finding.ts", "diagnostics/input.ts", "diagnostics/location.ts", "diagnostics/refusal.ts",
    "diagnostics/related.ts", "diagnostics/reports.ts", "diagnostics/site.ts", "diagnostics/trail.ts",
    "evaluate/cleanup.ts", "evaluate/collections.ts", "evaluate/constants.ts", "evaluate/continuations.ts",
    "evaluate/delivery.ts", "evaluate/eligibility.ts", "evaluate/evaluation.ts", "evaluate/execute.ts",
    "evaluate/facts.ts", "evaluate/frame.ts", "evaluate/functions.ts", "evaluate/operands.ts",
    "evaluate/release.ts", "evaluate/slots.ts", "evaluate/storage.ts",
    "names/closure.ts", "names/components.ts", "names/core.ts", "names/declaration.ts", "names/modules.ts",
    "names/paths.ts", "names/relative.ts", "names/standard.ts",
    "platform/bits.ts", "platform/text.ts",
    "program/boundary.ts", "program/function.ts", "program/inputs.ts", "program/layout.ts", "program/nesting.ts", "program/program.ts",
    "program/signature.ts",
    "project/contracts.ts", "project/input-data.ts", "project/input.ts",
    "signatures/annotations.ts", "signatures/capabilities.ts", "signatures/contracts.ts",
    "signatures/external.ts", "signatures/headers.ts", "signatures/inputs.ts", "signatures/interfaces.ts",
    "signatures/kinds.ts", "signatures/origin-paths.ts", "signatures/origins.ts", "signatures/static.ts",
    "signatures/storage.ts", "signatures/threads.ts", "signatures/type-syntax.ts",
    "source/catalog.ts", "source/cursor.ts", "source/external.ts", "source/limits.ts", "source/parameter.ts",
    "source/position.ts", "source/project.ts", "source/provider-effects.ts", "source/span.ts",
    "syntax/arrow-lookahead.ts", "syntax/assignment.ts", "syntax/builder.ts", "syntax/characters.ts",
    "syntax/children.ts", "syntax/declaration-data.ts", "syntax/declaration-roles.ts", "syntax/declaration.ts",
    "syntax/declarations.ts", "syntax/escapes.ts", "syntax/events.ts", "syntax/expression-data.ts",
    "syntax/expression.ts", "syntax/expressions.ts", "syntax/external-slot.ts", "syntax/file-tree.ts",
    "syntax/file.ts", "syntax/grammar.ts", "syntax/leaves.ts", "syntax/legacy.ts", "syntax/members.ts",
    "syntax/modifier.ts", "syntax/modules.ts", "syntax/node.ts", "syntax/numbers.ts", "syntax/operands.ts",
    "syntax/operation-roles.ts", "syntax/operators.ts", "syntax/precedence.ts", "syntax/production.ts",
    "syntax/punctuation.ts", "syntax/scan.ts", "syntax/statement-data.ts", "syntax/statement.ts",
    "syntax/statements.ts", "syntax/terminals.ts", "syntax/token.ts", "syntax/tree.ts", "syntax/type-data.ts",
    "syntax/type-syntax.ts", "syntax/types.ts",
    "types/arithmetic.ts", "types/bounds.ts", "types/domains.ts", "types/formation.ts", "types/literals.ts",
    "types/numbers.ts", "types/operators.ts", "types/origin-projection.ts", "types/origins.ts",
    "types/patterns.ts", "types/relations.ts", "types/substitution.ts", "types/type-names.ts",
    "types/type-rows.ts", "types/value.ts",
];

// MODULES.md §1–2. Decisions flow from syntax and project input to the
// session and publication. Only the session may ask for finalization.
const layers = new Map<string, string[]>([
    ["platform", ["platform"]],
    ["base", ["platform", "base"]],
    ["source", ["platform", "base", "source"]],
    ["diagnostics", ["platform", "base", "source", "diagnostics"]],
    ["project", ["platform", "base", "source", "diagnostics", "project"]],
    ["syntax", ["platform", "base", "source", "diagnostics", "syntax"]],
    ["names", ["platform", "base", "source", "diagnostics", "syntax", "names"]],
    ["binding", ["platform", "base", "source", "diagnostics", "syntax", "names", "binding"]],
    ["types", ["platform", "base", "source", "diagnostics", "syntax", "names", "types"]],
    ["signatures", ["platform", "base", "source", "diagnostics", "syntax", "names", "binding", "types", "signatures"]],
    ["core", ["platform", "base", "source", "syntax", "names", "types", "core"]],
    ["program", ["platform", "base", "source", "syntax", "names", "types", "core", "program"]],
    ["check", ["platform", "base", "source", "diagnostics", "syntax", "names", "binding", "types", "signatures", "check", "evaluate"]],
    ["evaluate", ["platform", "base", "source", "diagnostics", "syntax", "names", "types", "signatures", "evaluate"]],
    ["checked", ["platform", "base", "source", "diagnostics", "syntax", "names", "binding", "types", "signatures", "check", "checked"]],
    ["index.ts", ["platform", "base", "source", "diagnostics", "project", "types", "checked"]],
]);

const evaluationFacts = new Set([
    "binding/scopes.ts", "check/action-columns.ts", "check/action-kinds.ts", "check/call-targets.ts",
    "check/contexts.ts", "check/control.ts", "check/environment.ts", "check/flow-actions.ts",
    "check/instances.ts", "check/operations.ts", "check/preparation.ts", "check/storage-actions.ts",
    "check/witnesses.ts",
]);

function layer(path: string): string {
    return path.split("/", 1)[0] ?? "";
}

export function allowed(file: string, target: string, runtime: boolean): boolean {
    if (file === target || target === "index.ts") return false;
    if (target.startsWith("node:")) return false;
    if (file === "platform/defaults.ts") {
        return target === "project/input-data.ts" || !runtime && [
            "platform/input.ts", "source/limits.ts", "source/project.ts", "project/contracts.ts",
        ].includes(target);
    }
    if (target === "platform/defaults.ts") return file === "index.ts";
    if (target === "check/session.ts") return file === "index.ts";
    if (file === "check/session.ts" && ["project/input.ts", "project/input-data.ts", "checked/finalize.ts",
        "checked/outcome.ts"].includes(target)) return true;
    const from = layer(file);
    const to = layer(target);
    if (from === "check" && to === "evaluate") {
        return target === "evaluate/constants.ts" || target === "evaluate/eligibility.ts";
    }
    if (from === "evaluate" && evaluationFacts.has(target)) return to !== "binding" || !runtime;
    return layers.get(from)?.includes(to) ?? false;
}
