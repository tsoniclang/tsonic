/** [lld]
 * Data and work: Type grammar, constraints, record types, which are also the maps of origins, and static arguments
 * Excludes: deciding whether a type is permitted
 * Parse conditional types right associatively below unions, and intersections before unions.
 * Keep an intersection as one node under a binder, including a leading ampersand.
 * Its members are syntax until formation determines their kind. An application pays for
 * each argument, including an entry list. On entering that list check depth only.
 * Recognize infer and its optional constraint only in a pattern. Keep a list of labelled or
 * unlabelled entries in a type argument without assigning meaning to its head. Parse out contextually
 * in a parameter list. Preserve angle bracket nesting and the existing array extent grammar.
 */

import { design } from "../../design.js";
import { Primitive } from "../tokens/leaves.js";
import { type TypeProduction } from "../../platform/vocabulary.js";
import { type Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";

export function builtin(scanner: Scanner): Primitive | null {
    design();
}

export type ReadExpression = (
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
) => boolean;

export function readType(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    production: TypeProduction,
    depth: uint32,
): boolean {
    design();
}

export function readArray(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
    read: ReadExpression,
): boolean {
    design();
}

export function readResult(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    design();
}

export function readTypeArgument(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    design();
}

export function readBound(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    production: TypeProduction,
    depth: uint32,
): boolean {
    design();
}

export function typeParameters(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    defaults: boolean,
    reports: mut<Reports>,
): boolean {
    design();
}
