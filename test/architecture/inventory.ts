// Independent inventory of the three roles in SELF-HOSTING.md.
export const host = [
    "platform/choice.ts", "platform/core.ts", "platform/defaults.ts", "platform/ieee.ts",
    "platform/identity.ts", "platform/input.ts", "platform/list.ts", "platform/names.ts", "platform/private.ts",
    "platform/strings.ts", "platform/unicode.ts", "platform/utf8.ts", "platform/vocabulary.ts",
    "platform/wide.ts", "platform/words.ts",
];
export const portable = [
    "index.ts",
    "base/arena.ts", "base/digits.ts", "base/id-list.ts", "base/id-sets.ts", "base/id.ts", "base/order.ts",
    "base/pair-index.ts", "base/range.ts", "base/stack.ts", "base/table.ts", "base/text-index.ts",
    "base/uint32-vector.ts",
    "core/block.ts", "core/body.ts", "core/build.ts", "core/builder.ts", "core/call.ts", "core/compute.ts",
    "core/constant.ts", "core/control.ts", "core/delivery.ts", "core/edge.ts", "core/function.ts",
    "core/inputs.ts", "core/key.ts", "core/layout.ts", "core/marks.ts", "core/operation.ts", "core/origin.ts",
    "core/place.ts", "core/pool.ts", "core/release.ts", "core/run.ts", "core/signature.ts", "core/slot.ts",
    "core/transfer.ts", "core/verified.ts", "core/walk.ts",
    "diagnostics/admission.ts", "diagnostics/charge.ts", "diagnostics/codes.ts", "diagnostics/counter.ts",
    "diagnostics/detail.ts", "diagnostics/diagnostics.ts", "diagnostics/dimensions.ts",
    "diagnostics/finding.ts", "diagnostics/input.ts", "diagnostics/location.ts", "diagnostics/refusal.ts",
    "diagnostics/reports.ts", "diagnostics/trail.ts",
    "evaluate/account.ts", "evaluate/activity.ts", "evaluate/build.ts", "evaluate/call.ts",
    "evaluate/compute.ts", "evaluate/constants.ts", "evaluate/control.ts", "evaluate/flags.ts",
    "evaluate/frame.ts", "evaluate/location.ts", "evaluate/machine.ts", "evaluate/memory.ts",
    "evaluate/outcome.ts", "evaluate/release.ts", "evaluate/result.ts", "evaluate/run.ts", "evaluate/source.ts",
    "evaluate/transfer.ts", "evaluate/value.ts",
    "flow/deltas.ts", "flow/facts.ts", "flow/paths.ts", "flow/regions.ts", "flow/seeds.ts",
    "instances/keys.ts", "instances/normalize.ts", "instances/relocate.ts", "instances/substitute.ts",
    "instances/template.ts",
    "lowering/arrays.ts", "lowering/assignment.ts", "lowering/calls.ts", "lowering/coalesce.ts",
    "lowering/conditions.ts", "lowering/construction.ts", "lowering/expressions.ts", "lowering/frame.ts",
    "lowering/loops.ts", "lowering/lower.ts", "lowering/operators.ts", "lowering/pins.ts", "lowering/places.ts",
    "lowering/tasks.ts", "lowering/transfers.ts", "lowering/unions.ts", "lowering/values.ts",
    "names/captures.ts", "names/closure.ts", "names/components.ts", "names/core.ts", "names/declaration.ts",
    "names/heads.ts", "names/inputs.ts", "names/links.ts", "names/locals.ts", "names/members.ts",
    "names/modules.ts", "names/paths.ts", "names/relative.ts", "names/resolve-names.ts", "names/scopes.ts",
    "names/standard.ts", "names/symbol.ts", "names/type-order.ts",
    "platform/bits.ts", "platform/text.ts",
    "program/applications.ts", "program/boundary.ts", "program/compile.ts", "program/declarations.ts",
    "program/demand.ts", "program/entries.ts", "program/layouts.ts", "program/loans.ts", "program/nesting.ts",
    "program/program.ts", "program/promises.ts", "program/sites.ts", "program/targets.ts",
    "project/check.ts", "project/contracts.ts", "project/input-data.ts", "project/input.ts",
    "public/check.ts", "public/diagnostic.ts", "public/issue.ts", "public/limit.ts", "public/program.ts",
    "signatures/annotations.ts", "signatures/applications.ts", "signatures/capabilities.ts",
    "signatures/contracts.ts", "signatures/external.ts", "signatures/headers.ts", "signatures/inputs.ts",
    "signatures/interfaces.ts", "signatures/kinds.ts", "signatures/named-types.ts",
    "signatures/origin-paths.ts", "signatures/origins.ts", "signatures/overloads.ts",
    "signatures/publication.ts", "signatures/requests.ts", "signatures/specialize.ts", "signatures/static.ts",
    "signatures/storage.ts", "signatures/threads.ts", "signatures/type-syntax.ts",
    "source/catalog.ts", "source/cursor.ts", "source/external.ts", "source/limits.ts", "source/parameter.ts",
    "source/position.ts", "source/project.ts", "source/provider-effects.ts", "source/span.ts",
    "syntax/arrow-lookahead.ts", "syntax/assignment.ts", "syntax/builder.ts", "syntax/characters.ts",
    "syntax/children.ts", "syntax/declaration-data.ts", "syntax/declaration-roles.ts", "syntax/declaration.ts",
    "syntax/declarations.ts", "syntax/escapes.ts", "syntax/events.ts", "syntax/expression-data.ts",
    "syntax/expression.ts", "syntax/expressions.ts", "syntax/external-slot.ts", "syntax/file-tree.ts",
    "syntax/file.ts", "syntax/grammar.ts", "syntax/leaves.ts", "syntax/members.ts", "syntax/modifier.ts",
    "syntax/modules.ts", "syntax/node.ts", "syntax/numbers.ts", "syntax/operands.ts",
    "syntax/operation-roles.ts", "syntax/operators.ts", "syntax/precedence.ts", "syntax/production.ts",
    "syntax/punctuation.ts", "syntax/scan.ts", "syntax/statement-data.ts", "syntax/statement.ts",
    "syntax/statements.ts", "syntax/terminals.ts", "syntax/token.ts", "syntax/tree.ts", "syntax/type-data.ts",
    "syntax/type-syntax.ts", "syntax/types.ts",
    "types/arithmetic.ts", "types/bounds.ts", "types/domains.ts", "types/environments.ts", "types/faults.ts",
    "types/formation.ts", "types/literals.ts", "types/numbers.ts", "types/operators.ts",
    "types/origin-projection.ts", "types/origins.ts", "types/patterns.ts", "types/properties.ts",
    "types/relations.ts", "types/requirements.ts", "types/sequences.ts", "types/substitution.ts",
    "types/type-names.ts", "types/type-rows.ts", "types/unions.ts", "types/value.ts",
    "typing/application.ts", "typing/arrays.ts", "typing/assignment.ts", "typing/body.ts", "typing/calls.ts",
    "typing/check.ts", "typing/coalesce.ts", "typing/conditions.ts", "typing/construction.ts",
    "typing/context.ts", "typing/conversions.ts", "typing/exits.ts", "typing/expressions.ts",
    "typing/findings.ts", "typing/installation.ts", "typing/known.ts", "typing/literals.ts", "typing/locals.ts",
    "typing/members.ts", "typing/narrowing.ts", "typing/observations.ts", "typing/operands.ts",
    "typing/operators.ts", "typing/paths.ts", "typing/patterns.ts", "typing/places.ts", "typing/spine.ts",
    "typing/statements.ts", "typing/targets.ts", "typing/tasks.ts", "typing/transfers.ts",
    "verify/access.ts", "verify/arrival.ts", "verify/blame.ts", "verify/effects.ts", "verify/evidence.ts",
    "verify/forward.ts", "verify/frames.ts", "verify/handover.ts", "verify/holdings.ts", "verify/journal.ts",
    "verify/lists.ts", "verify/loans.ts", "verify/origins.ts", "verify/outcome.ts", "verify/ownership.ts",
    "verify/publish.ts", "verify/recording.ts", "verify/records.ts", "verify/release.ts",
    "verify/replacement.ts", "verify/rule.ts", "verify/scan.ts", "verify/scopes.ts", "verify/state.ts",
    "verify/storage.ts", "verify/subjects.ts", "verify/supply.ts", "verify/supports.ts", "verify/uses.ts",
    "verify/verify.ts", "verify/waiting.ts",
];

const layers = new Map<string, string[]>([
    ["platform", ["platform"]],
    ["base", ["platform", "base"]],
    ["source", ["platform", "base", "source"]],
    ["diagnostics", ["platform", "base", "source", "diagnostics"]],
    ["project", ["platform", "base", "source", "diagnostics", "syntax", "names", "program", "project"]],
    ["syntax", ["platform", "base", "source", "diagnostics", "syntax"]],
    ["names", ["platform", "base", "source", "diagnostics", "syntax", "names"]],
    ["types", ["platform", "base", "source", "diagnostics", "syntax", "names", "types"]],
    ["signatures", ["platform", "base", "source", "diagnostics", "syntax", "names", "types", "signatures"]],
    ["flow", ["platform", "base", "flow"]],
    ["typing", ["platform", "base", "source", "diagnostics", "syntax", "names", "types", "signatures", "flow", "typing"]],
    ["core", ["platform", "base", "source", "syntax", "names", "types", "core"]],
    ["lowering", ["platform", "base", "source", "diagnostics", "syntax", "names", "types", "typing", "core", "lowering"]],
    ["evaluate", ["platform", "base", "syntax", "names", "types", "core", "evaluate"]],
    ["verify", ["platform", "base", "source", "diagnostics", "syntax", "names", "types", "core", "flow", "verify"]],
    ["instances", ["platform", "base", "types", "core", "instances"]],
    ["program", ["platform", "base", "source", "syntax", "names", "types", "signatures", "typing", "core", "lowering", "verify", "instances", "diagnostics", "program"]],
    ["public", ["platform", "base", "source", "diagnostics", "program", "public"]],
    ["index.ts", ["platform", "source", "diagnostics", "program", "project", "public"]],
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
    return layers.get(layer(file))?.includes(layer(target)) ?? false;
}
