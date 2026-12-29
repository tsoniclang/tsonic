/** [lld]
 * Keep both binding identities and the exact acquisition of a checked
 * pattern delivery together with the check across selection.
 * Relocate the selected place with each surviving Store or Update.
 * When only the destination evaluation survives, discard the store evidence.
 * Owns: Close the retained statements, ordered children and transfer destinations in one body
 * Excludes: Deciding truth, resolving a loop by nesting or computing verification exits
 */

import type { BodyRows } from "../core/bodies/body.js";
import type { Child, ExpressionRow, Pause, StatementRow } from "../core/bodies/links.js";
import type { Choose, StatementKind, Traversal } from "../core/bodies/statements.js";
import type { BodyStamp, Point, ScopeRef, StatementRef } from "../core/bodies/structure.js";
import { design } from "../design.js";
import type { ConstantId } from "../core/storage/constant.js";
import type { Origin } from "../core/storage/origin.js";
import type { mut, uint32 } from "../platform/core.js";
import type { List } from "../platform/list.js";
import type { Occurrences } from "./occurrences.js";

/**
 * [lld] Fill reserved positions exactly once, even for an arm shared by labels and a default. A static Branch
 * keeps required test effects as ordered evaluations once before its selected child in the original sequence.
 * Drop the other subtree. A dynamic Branch keeps
 * the decision on the evaluated child and both actual successors. A silenced handler loses its error local.
 * Preserve finally and its after point independently. Splice the protected body only at an actual unwrap.
 * Keep leavesFinalizer and all three Protected.offers flags false through
 * specialization. Discarded arms cannot supply selected exits or offers.
 */
export function statements(
    ids: Occurrences,
    rows: BodyRows,
    values: mut<List<ExpressionRow>>,
    fallback: ConstantId | null,
): List<StatementRow> {
    design();
}

/**
 * [lld] Reserve empty destinations after the regular statement positions. Append new expression rows to the
 * already allocated values. Keep these rows local to this transformation. Never append extra proof steps.
 */
class Additions {
    constructor(first: uint32, values: mut<List<ExpressionRow>>, fallback: ConstantId | null) {
        design();
    }

    /** [lld] Preserve the original decision or introduce only the reached false predicate and its own test. */
    predicate(this: mut<Additions>, ids: Occurrences, value: Child): Child {
        design();
    }

    /** [lld] Each impossible destination has a distinct statement identity. */
    empty(this: mut<Additions>, owner: BodyStamp, origin: Origin): StatementRef {
        design();
    }

    /** [lld] Finish the reserved empty sequences. No control path can enter them or leave a live scope. */
    finish(result: mut<List<StatementRow>>, scope: ScopeRef): void {
        design();
    }
}

/**
 * [lld] Follow existing named roles. Preserve sequence entry and fallthrough, initializer order, destructure
 * holes and acquisitions, split access, and replacement before installation. Retain PatternCheck at its
 * precise sequence position, including the limit child, fixed index and point of the bound. Translate
 * both the saved count and the skipped elements binding with the same map as their later reads.
 * Relocate Loop.exhausted with its surviving test. When folding removes
 * the test, remove its implicit departure too. An explicit replacement
 * break keeps its own departure, including after a post-test on continue.
 * A loop with a folded false pre-test has an impossible empty destination in place of its eliminated
 * body. Keep predicate effects before its known answer. Never keep the unused scope or run the step.
 * If the initializer is retained without a destination, replace the declaration by Evaluate of
 * that same child, preserving its scope, failures, and take. Do not create a layout for its old slot.
 * A conditional Store has one place. Retain its old observation, presence or truth test, decision and writing
 * polarity when dynamic. A determined write needs no second decision. A determined skip evaluates the
 * destination only, without retaining any demand of the right side, replacement or installation.
 * Keep the selector and bounds,
 * old read with its relocated copy binding, right use, computation and activation in order for Update or the bound place and Store equivalent.
 * Specialize the selected place, conditional branch and previous operand
 * together. Relocate both store points only for a surviving write.
 * Rebind both the observation and its first read in Store.previous.
 * Rebind return and throw payloads, CloseBody, and the transfer and three pause points of each offer.
 * Map exact break and continue targets, including forward references. Never re-resolve a label.
 */
function statement(ids: Occurrences, id: StatementRef, extra: mut<Additions>): StatementKind<Child, Pause, Point> {
    design();
}

/**
 * [lld] Evaluate the subject once. Consult each key's and guard's own Child.decision in order. A false
 * result skips only its edge. A true result skips later alternatives on that path. Keep prior dynamic
 * alternatives and any effectful final test. An empty final key list is a default only when reached.
 * Preserve a shared miss/body reference and distinguish a missing default from an empty body.
 * A false key or guard whose effects remain becomes Prefix(original evaluation, false) at that exact use.
 * Give the prefix its own Observe and Test. Only false can complete. A pure false guard following live keys needs
 * just the literal with a Test. A folded true predicate with required effects keeps its original test.
 * Carry constant ids with the retained keys, preserving key order through trimming. On specialization
 * use the same constant relocation as for literals. Require one id per key when present. Do not derive
 * a constant from a predicate. The default arm and computed predicates carry no constant list.
 * With a surviving constant list relocate that original arm's label points once,
 * dropping only erased phases. Otherwise discard the label points as well.
 * New impossible destinations are empty sequences. The original body may still be reachable on a miss.
 */
function choice(ids: Occurrences, id: StatementRef, value: Choose<Child>, extra: mut<Additions>): Choose<Child> {
    design();
}

/**
 * [lld] Keep the source, protocol, index or cursor advance, request and optional pause, item binding, delivery,
 * body, exhaustion, close, continue and break on the same traversal. Rebind even the points of an empty body.
 * Remap the retained element or scalar position separately from the item. Preserve the source acquisition
 * binding used on later requests and departures, including a source used only on early close.
 * Ordinary loops keep initializer, before/after test position and step separately from these protocols.
 */
function traversal(ids: Occurrences, value: Traversal<Child, Pause, Point>): Traversal<Child, Pause, Point> {
    design();
}
