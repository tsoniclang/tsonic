import { readFile } from "node:fs/promises";

// Paths are relative to the supplied src directory. Every body is a library root.
export const sources = [
    "index.ts",
    "base/identity/arena.ts", "base/order/circles.ts", "base/text/digits.ts", "base/order/graph.ts", "base/identity/list.ts", "base/identity/sets.ts", "base/identity/id.ts",
    "base/order/order.ts", "base/identity/pair-index.ts", "base/order/range.ts", "base/text/scalar-rows.ts", "base/order/stack.ts", "base/identity/table.ts",
    "base/text/text-index.ts", "base/text/text-order.ts", "base/identity/uint32-vector.ts", "base/text/units.ts",
    "core/storage/block.ts", "core/bodies/body.ts", "core/operations/build.ts", "core/bodies/builder.ts", "core/operations/call.ts", "core/operations/compute.ts",
    "core/storage/constant.ts", "core/operations/control.ts", "core/storage/delivery.ts", "core/bodies/edge.ts", "core/bodies/fillers.ts", "core/bodies/function.ts",
    "core/bodies/inputs.ts", "core/storage/key.ts", "core/storage/layout.ts", "core/storage/marks.ts", "core/operations/operation.ts", "core/storage/origin.ts",
    "core/operations/parts.ts", "core/storage/place.ts", "core/storage/pool.ts", "core/bodies/release.ts", "core/storage/run.ts", "core/storage/signature.ts", "core/storage/slot.ts", "core/operations/split.ts",
    "core/operations/transfer.ts", "core/bodies/verified.ts", "core/bodies/walk.ts", "core/bodies/ways.ts",
    "diagnostics/admission.ts", "diagnostics/charge.ts", "diagnostics/codes.ts", "diagnostics/counter.ts",
    "diagnostics/detail.ts", "diagnostics/diagnostics.ts", "diagnostics/dimensions.ts", "diagnostics/finding.ts",
    "diagnostics/input.ts", "diagnostics/location.ts", "diagnostics/made.ts", "diagnostics/refusal.ts", "diagnostics/reports.ts",
    "diagnostics/withheld.ts",
    "evaluate/state/account.ts", "evaluate/state/activity.ts", "evaluate/operations/build.ts", "evaluate/control/call.ts", "evaluate/operations/computed.ts",
    "evaluate/operations/compute.ts", "evaluate/state/constants.ts", "evaluate/control/control.ts", "evaluate/operations/describe.ts", "evaluate/operations/digits.ts", "evaluate/state/entries.ts",
    "evaluate/state/flags.ts",
    "evaluate/state/frame.ts", "evaluate/operations/lists.ts", "evaluate/state/location.ts", "evaluate/state/machine.ts", "evaluate/operations/maps.ts",
    "evaluate/state/memory.ts",
    "evaluate/operations/letter-rows.ts", "evaluate/operations/letters.ts", "evaluate/state/outcome.ts", "evaluate/operations/parts.ts", "evaluate/control/release.ts", "evaluate/control/result.ts", "evaluate/control/run.ts", "evaluate/state/source.ts", "evaluate/operations/texts.ts",
    "evaluate/operations/transfer.ts", "evaluate/state/value.ts",
    "flow/deltas.ts", "flow/facts.ts", "flow/paths.ts", "flow/regions.ts", "flow/routes.ts", "flow/seeds.ts",
    "instances/active.ts", "instances/answers.ts", "instances/checks.ts", "instances/kept.ts", "instances/keys.ts", "instances/members.ts", "instances/normalize.ts", "instances/numbers.ts",
    "instances/part.ts", "instances/question.ts", "instances/relocate.ts", "instances/renumber.ts", "instances/shared-fields.ts", "instances/substitute.ts", "instances/template.ts",
    "instances/tidy.ts", "instances/uses.ts", "instances/witnesses.ts",
    "lowering/expressions/arrays.ts", "lowering/statements/assignment.ts", "lowering/calls/calls.ts", "lowering/expressions/closures.ts",
    "lowering/expressions/coalesce.ts", "lowering/values/conditions.ts", "lowering/frame/construction.ts", "lowering/frame/errors.ts",
    "lowering/expressions/expressions.ts", "lowering/statements/failure.ts", "lowering/frame/frame.ts", "lowering/calls/interfaces.ts",
    "lowering/statements/iteration.ts", "lowering/calls/joining.ts", "lowering/statements/loops.ts", "lowering/statements/lower.ts", "lowering/values/operators.ts", "lowering/statements/patterns.ts", "lowering/places/pins.ts", "lowering/places/places.ts",
    "lowering/expressions/records.ts", "lowering/frame/required.ts", "lowering/expressions/resources.ts", "lowering/statements/splits.ts", "lowering/expressions/suspension.ts", "lowering/expressions/tasks.ts",
    "lowering/places/transfers.ts", "lowering/places/unions.ts", "lowering/values/values.ts",
    "names/bindings/ambient.ts", "names/modules/ambient-names.ts", "names/bindings/arguments.ts", "names/declarations/ast-source.ts",
    "names/declarations/captures.ts", "names/resolution/class-constants.ts", "names/bindings/closure.ts", "names/modules/components.ts", "names/resolution/computed.ts", "names/declarations/core.ts", "names/declarations/declaration.ts", "names/declarations/destructuring.ts",
    "names/modules/discovery.ts", "names/declarations/fields.ts",
    "names/bindings/heads.ts", "names/bindings/inputs.ts", "names/declarations/language.ts", "names/modules/links.ts", "names/bindings/locals.ts", "names/bindings/members.ts", "names/modules/namespaces.ts",
    "names/declarations/outline.ts", "names/modules/paths.ts", "names/bindings/quoted.ts", "names/modules/relative.ts", "names/modules/resolution.ts", "names/resolution/resolve-names.ts", "names/resolution/scopes.ts",
    "names/declarations/standard.ts", "names/modules/stars.ts", "names/declarations/symbol.ts", "names/resolution/type-order.ts",
    "patterns/characters.ts", "patterns/flags.ts", "patterns/name-rows.ts", "patterns/pattern.ts", "patterns/properties.ts", "patterns/property-names.ts", "patterns/reader.ts",
    "platform/bits.ts", "platform/text.ts", "platform/vocabulary.ts",
    "program/search/activations.ts", "program/projection/answers.ts", "program/projection/applications.ts", "program/search/bodies.ts", "program/rows/body-list.ts",
    "program/templates/bonds.ts", "program/rows/boundary.ts", "program/targets/callers.ts", "program/targets/cases.ts", "program/assembly/compile.ts", "program/assembly/device.ts", "program/assembly/features.ts", "program/assembly/storage.ts", "program/assembly/uniformity.ts", "program/evaluation/constants.ts",
    "program/types/contents.ts", "program/projection/decisions.ts", "program/types/declarations.ts", "program/projection/deliveries.ts", "program/applications/demand.ts",
    "program/templates/dependencies.ts", "program/applications/entries.ts", "program/evaluation/evaluation.ts", "program/targets/exits.ts", "program/rows/externals.ts",
    "program/evaluation/fixed-values.ts", "program/evaluation/fragments.ts", "program/targets/flags.ts", "program/targets/frames.ts", "program/templates/groups.ts", "program/templates/initializers.ts",
    "program/applications/instantiate.ts", "program/rows/intact.ts", "program/rows/kernels.ts", "program/rows/kernel-checks.ts", "program/reads/late-reads.ts", "program/types/layouts.ts", "program/loans/flow.ts",
    "program/loans/nodes.ts", "program/loans/place.ts", "program/loans/scan.ts", "program/loans/sources.ts", "program/loans/table.ts",
    "program/loans/positions.ts", "program/rows/made.ts", "program/templates/needs.ts", "program/reads/nesting.ts", "program/rows/operands.ts", "program/rows/order.ts",
    "program/evaluation/outcomes.ts", "program/rows/outline.ts", "program/targets/outside.ts", "program/applications/pending.ts", "program/types/placement.ts", "program/evaluation/prerequisites.ts",
    "program/evaluation/private.ts", "program/rows/program.ts", "program/loans/promises.ts", "program/targets/reach.ts", "program/reads/read-rule.ts", "program/targets/refusal.ts", "program/targets/regions.ts",
    "program/targets/releases.ts", "program/targets/releasing.ts", "program/targets/reliances.ts", "program/templates/remaining.ts", "program/templates/requests.ts",
    "program/assembly/functions.ts", "program/assembly/kernels.ts",
    "program/assembly/rounds.ts", "program/search/search.ts", "program/targets/shared-owners.ts", "program/applications/sites.ts", "program/reads/slot-access.ts",
    "program/templates/sources.ts", "program/targets/stays.ts", "program/targets/supply.ts", "program/applications/targets.ts", "program/templates/templates.ts", "program/applications/translation.ts",
    "program/types/type-contents.ts", "program/types/type-text.ts", "program/evaluation/values.ts", "program/search/waiting.ts", "program/search/walk.ts",
    "project/check.ts", "project/collection.ts", "project/descriptions.ts", "project/input-data.ts", "project/input.ts", "project/places.ts",
    "project/project.ts", "project/wanted.ts",
    "public/check.ts", "public/diagnostic.ts", "public/issue.ts", "public/limit.ts", "public/program.ts", "public/wanted.ts",
    "signatures/types/annotations.ts", "signatures/contracts/applications.ts", "signatures/headers/applied.ts", "signatures/types/ast-types.ts", "signatures/descriptions/callbacks.ts", "signatures/types/capabilities.ts", "signatures/types/categories.ts",
    "signatures/contracts/completed.ts", "signatures/types/computed.ts", "signatures/relations/counterpart.ts", "signatures/relations/crossing.ts", "signatures/relations/constructor-bounds.ts", "signatures/contracts/contracts.ts", "signatures/relations/declared-text.ts", "signatures/contracts/defaults.ts", "signatures/descriptions/described.ts", "signatures/descriptions/described-order.ts", "signatures/inputs/external.ts", "signatures/relations/form.ts", "signatures/relations/growth.ts", "signatures/headers/headers.ts",
    "signatures/inputs/inputs.ts", "signatures/contracts/interfaces.ts", "signatures/inputs/kinds.ts", "signatures/inputs/loan-contents.ts", "signatures/types/named-types.ts", "signatures/inputs/numeric-bounds.ts",
    "signatures/inputs/origin-paths.ts", "signatures/inputs/origins.ts", "signatures/contracts/overloads.ts",
    "signatures/relations/places.ts", "signatures/relations/provided.ts", "signatures/types/publication.ts", "signatures/types/ranges.ts", "signatures/types/requests.ts", "signatures/headers/specialize.ts",
    "signatures/relations/releases.ts", "signatures/types/results.ts", "signatures/relations/shape-bounds.ts", "signatures/relations/shapes.ts", "signatures/inputs/static.ts", "signatures/types/storage.ts", "signatures/inputs/supply.ts", "signatures/types/threads.ts", "signatures/inputs/type-syntax.ts",
    "source/catalog.ts", "source/cursor.ts", "source/external.ts", "source/facts.ts", "source/items.ts", "source/limits.ts",
    "source/position.ts", "source/project.ts", "source/span.ts",
    "syntax/tokens/assignment.ts", "syntax/events/builder.ts",
    "syntax/nodes/children.ts", "syntax/declarations/computed.ts", "syntax/events/declaration-data.ts", "syntax/tokens/declaration-roles.ts", "syntax/nodes/declaration.ts",
    "syntax/declarations/declarations.ts", "syntax/expressions/destructuring.ts", "syntax/tokens/escapes.ts", "syntax/events/events.ts", "syntax/tree/expression-data.ts",
    "syntax/nodes/expression.ts", "syntax/expressions/expressions.ts", "syntax/events/file-tree.ts",
    "syntax/events/file.ts", "syntax/grammar/grammar.ts", "syntax/tokens/labels.ts", "syntax/tokens/leaves.ts", "syntax/grammar/left-out.ts", "syntax/grammar/lookahead.ts", "syntax/declarations/members.ts", "syntax/tokens/modifier.ts",
    "syntax/grammar/modules.ts", "syntax/nodes/node.ts", "syntax/tokens/numbers.ts", "syntax/expressions/operands.ts",
    "syntax/tokens/operation-roles.ts", "syntax/tokens/operators.ts", "syntax/nodes/parts.ts", "syntax/grammar/pattern-names.ts", "syntax/nodes/pattern.ts", "syntax/grammar/precedence.ts", "syntax/nodes/production.ts",
    "syntax/tokens/punctuation.ts", "syntax/expressions/records.ts", "syntax/tokens/scan.ts", "syntax/grammar/skim.ts", "syntax/events/statement-data.ts", "syntax/nodes/statement.ts",
    "syntax/declarations/statements.ts", "syntax/grammar/switches.ts", "syntax/tokens/terminals.ts", "syntax/tokens/token.ts", "syntax/tree/tree.ts", "syntax/events/type-data.ts",
    "syntax/nodes/type-syntax.ts", "syntax/grammar/types.ts",
    "types/domains/arithmetic.ts", "types/formation/bounds.ts", "types/rows/described.ts", "types/domains/domains.ts", "types/rows/environments.ts", "types/builtins/faults.ts",
    "types/formation/formation.ts", "types/formation/static.ts", "types/domains/integers.ts", "types/relations/keys.ts", "types/domains/literals.ts", "types/domains/numbers.ts", "types/builtins/open-numbers.ts", "types/builtins/operations.ts", "types/domains/operators.ts",
    "types/relations/origin-projection.ts", "types/rows/origins.ts", "types/relations/patterns.ts", "types/formation/quotations.ts", "types/rows/records.ts", "types/relations/relations.ts",
    "types/relations/requirements.ts", "types/rows/sequences.ts", "types/domains/steps.ts", "types/relations/substitution.ts", "types/rows/type-names.ts", "types/relations/type-text.ts",
    "types/rows/type-rows.ts", "types/rows/unions.ts", "types/domains/value.ts",
    "typing/inference/alternatives.ts", "typing/calls/application.ts", "typing/collections/arrays.ts", "typing/calls/arrow-results.ts", "typing/closures/arrows.ts",
    "typing/statements/assignment.ts", "typing/context/attempt.ts", "typing/rows/body.ts", "typing/rows/bounds.ts", "typing/collections/brackets.ts", "typing/closures/callables.ts",
    "typing/inputs/callee.ts", "typing/expressions/calling.ts", "typing/calls/calls.ts", "typing/calls/candidates.ts", "typing/closures/captures.ts", "typing/bodies/check.ts", "typing/inference/claims.ts",
    "typing/choices/coalesce.ts", "typing/bodies/compiling.ts", "typing/expressions/computed.ts", "typing/choices/conditions.ts", "typing/inputs/construction.ts", "typing/context/context.ts",
    "typing/values/conversions.ts", "typing/context/dependencies.ts", "typing/calls/effects.ts", "typing/closures/enclosing.ts",
    "typing/branches/endings.ts", "typing/branches/errors.ts", "typing/branches/exits.ts", "typing/rows/expressions.ts", "typing/calls/externals.ts",
    "typing/inference/equations.ts", "typing/statements/failure.ts", "typing/rows/field-rows.ts", "typing/places/findings.ts", "typing/bodies/forwarding.ts", "typing/bodies/fragment.ts", "typing/branches/guards.ts", "typing/collections/indexed.ts", "typing/inference/inference.ts",
    "typing/places/installation.ts", "typing/inference/interfaces.ts", "typing/collections/introductions.ts", "typing/statements/iteration.ts", "typing/branches/joining.ts", "typing/rows/known.ts", "typing/values/literals.ts",
    "typing/rows/locals.ts", "typing/collections/members.ts", "typing/places/missing.ts", "typing/context/narrowing.ts", "typing/rows/offers.ts", "typing/choices/operands.ts", "typing/values/operators.ts",
    "typing/calls/omissions.ts", "typing/inference/overloads.ts", "typing/rows/paths.ts", "typing/statements/pattern-assignments.ts", "typing/patterns/bindings.ts",
    "typing/patterns/elements.ts", "typing/patterns/records.ts", "typing/places/pattern-sources.ts", "typing/patterns/steps.ts", "typing/values/patterns.ts", "typing/values/peers.ts", "typing/places/places.ts", "typing/values/quotations.ts", "typing/calls/quoting.ts",
    "typing/collections/record-parts.ts", "typing/expressions/records.ts", "typing/branches/releases.ts", "typing/context/requests.ts", "typing/resources/resources.ts", "typing/places/return-places.ts", "typing/rows/returned.ts", "typing/bodies/settling.ts", "typing/places/shared-fields.ts", "typing/values/slices.ts", "typing/calls/solutions.ts", "typing/expressions/spine.ts", "typing/patterns/splits.ts", "typing/collections/spread.ts", "typing/expressions/stack.ts",
    "typing/rows/statements.ts", "typing/inputs/static.ts", "typing/resources/suspension.ts", "typing/statements/switches.ts", "typing/rows/targets.ts", "typing/expressions/tasks.ts",
    "typing/places/transfers.ts", "typing/context/trials.ts", "typing/inference/unions.ts", "typing/resources/unknowns.ts", "typing/statements/updates.ts", "typing/statements/value-cases.ts",
    "typing/calls/waiting.ts",
    "verify/places/access.ts", "verify/state/arms.ts", "verify/obligations/arrival.ts", "verify/obligations/blame.ts", "verify/effects/callers.ts",
    "verify/obligations/closing.ts", "verify/effects/course.ts", "verify/effects/crossings.ts", "verify/places/demands.ts", "verify/effects/effects.ts", "verify/state/entries.ts", "verify/effects/escapes.ts", "verify/state/evidence.ts", "verify/obligations/fallible.ts",
    "verify/checks/forward.ts", "verify/effects/frames.ts", "verify/releases/handover.ts", "verify/obligations/holdings.ts", "verify/obligations/installing.ts", "verify/places/conditions.ts",
    "verify/state/inside.ts", "verify/places/journal.ts", "verify/obligations/known.ts",
    "verify/places/lists.ts", "verify/checks/loans.ts", "verify/state/makers.ts", "verify/places/origins.ts", "verify/effects/outcome.ts", "verify/checks/ownership.ts", "verify/obligations/parts.ts", "verify/places/pins.ts",
    "verify/releases/publish.ts", "verify/obligations/quiet.ts", "verify/state/recording.ts", "verify/places/records.ts", "verify/releases/release.ts", "verify/state/remainder.ts",
    "verify/releases/retention.ts", "verify/state/returns.ts", "verify/effects/rule.ts", "verify/checks/scan.ts", "verify/state/scopes.ts", "verify/places/spares.ts",
    "verify/places/splits.ts", "verify/releases/standing.ts", "verify/state/state.ts", "verify/state/storage.ts", "verify/state/subjects.ts", "verify/effects/suppliers.ts",
    "verify/places/supply.ts", "verify/state/supports.ts", "verify/releases/suspension.ts", "verify/obligations/threads.ts", "verify/obligations/unfinished.ts",
    "verify/places/uses.ts", "verify/checks/verify.ts", "verify/effects/waiting.ts", "verify/checks/ways.ts",
];

// Added only to a backend which opts in. The frontend root list stays unchanged.
export const wgsl = [
    "wgsl/body.ts",
    "wgsl/construction.ts",
    "wgsl/control.ts",
    "wgsl/faults.ts",
    "wgsl/index.ts",
    "wgsl/layout.ts",
    "wgsl/memory.ts",
    "wgsl/numbers.ts",
    "wgsl/print.ts",
    "wgsl/profile.ts",
    "wgsl/selection.ts",
    "wgsl/tree.ts",
    "wgsl/types.ts",
    "wgsl/validate.ts",
    "wgsl/values.ts",
];

// Add the component beside src/ in the target package. Its imports of the compiler
// must refer to the same Program and Id declarations as the rest of that target.
export async function wgslSources(add, map) {
    const imports = new Set();
    for (const path of wgsl) {
        const text = await readFile(new URL("../src/" + path, import.meta.url), "utf8");
        const source = text.replace(/ from "\.\.\/([a-z0-9/-]+)\.js";/g, (_, name) => {
            imports.add(name);
            return ' from "@' + name + '";';
        });
        add(path, Buffer.from(source), null);
    }
    for (const name of [...imports].sort()) map("@" + name, name + ".ts");
}

export function withWgsl(inputs) {
    return { ...inputs, async extend(add, map) {
        const mapped = new Map();
        function remember(name, path) {
            if (mapped.has(name) && mapped.get(name) !== path) throw Error("Conflicting compiler import " + name);
            mapped.set(name, path);
        }
        await inputs.extend(add, remember);
        await wgslSources(add, remember);
        for (const [name, path] of mapped) map(name, path);
    } };
}
