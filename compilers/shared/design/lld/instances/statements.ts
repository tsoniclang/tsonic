/** [lld]
 * Owns: Close the retained statements, ordered children and transfer destinations in one body
 * Excludes: Deciding truth, resolving a loop by nesting or computing verification exits
 */

import type { BodyRows } from "../core/bodies/body.js";
import type { Child, Pause, StatementRow } from "../core/bodies/links.js";
import type { Choose, StatementKind, Traversal } from "../core/bodies/statements.js";
import type { Point, StatementRef } from "../core/bodies/structure.js";
import { design } from "../design.js";
import type { List } from "../platform/list.js";
import type { Occurrences } from "./occurrences.js";

/**
 * [lld] Fill reserved positions exactly once, even for an arm shared by labels and a default. A static Branch
 * keeps required test effects as ordered evaluations once before its selected child in the original sequence.
 * Drop the other subtree. A dynamic Branch keeps
 * the decision on the evaluated child and both actual successors. A silenced handler loses its error local.
 * Preserve finally and its after point independently. Splice the protected body only at an actual unwrap.
 */
export function statements(ids: Occurrences, rows: BodyRows): List<StatementRow> {
    design();
}

/**
 * [lld] Follow existing named roles. Preserve sequence entry and fallthrough, initializer order, destructure
 * holes and acquisitions, split access, and replacement before installation. Keep the selector and bounds,
 * old read, right use, computation and activation in order for Update or the bound place and Store equivalent.
 * Rebind return and throw payloads, CloseBody, and the transfer and three pause points of each offer.
 * Map exact break and continue targets, including forward references. Never re-resolve a label.
 */
function statement(ids: Occurrences, rows: BodyRows, id: StatementRef): StatementKind<Child, Pause, Point> {
    design();
}

/**
 * [lld] Evaluate the subject once. Consult each key's and guard's own Child.decision in order. A false
 * result skips only its edge. A true result skips later alternatives on that path. Keep prior dynamic
 * alternatives and any effectful final test. An empty final key list is a default only when reached.
 * Preserve a shared miss/body reference and distinguish a missing default from an empty body.
 */
function choice(ids: Occurrences, rows: BodyRows, value: Choose<Child>): Choose<Child> {
    design();
}

/**
 * [lld] Keep the source, protocol, index or cursor advance, request and optional pause, item binding, delivery,
 * body, exhaustion, close, continue and break on the same traversal. Rebind even the points of an empty body.
 * Ordinary loops keep initializer, before/after test position and step separately from these protocols.
 */
function traversal(
    ids: Occurrences,
    rows: BodyRows,
    value: Traversal<Child, Pause, Point>,
): Traversal<Child, Pause, Point> {
    design();
}
