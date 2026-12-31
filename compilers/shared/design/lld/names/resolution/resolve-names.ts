/** [lld]
 * The boolean and string read operations require a call head. A local value or
 * type binder keeps its lexical priority. Neither operation provides a member namespace.
 * An application selected in a static input has a value family at its head.
 * Record that use as a mandatory expression with the original input domain.
 * A formal can be declared after its use. Keep each candidate family and
 * its type alternative until the formal's bound has a resolved identity.
 * Finish these choices before collecting expression dependencies, also in
 * late text. A forward declaration has the same inputs as an earlier one.
 * A dotted static argument can name a field of an immutable local. When
 * its formal is pending, publish its existing lexical source after resolving
 * that bound and before collecting dependencies, just as for a call head.
 * Nested arguments retain the formal roles of their own callable.
 * Resolve each supplied position even when the remaining arguments need equality evidence.
 * Data and work: Walk occurrences in source order and record type and value answers
 * Resolve the children of an intersection independently. The caller establishes the requested kind.
 * A hole in a constructor entry is local syntax and cannot introduce an unresolved global.
 * A receiver or direct call head can denote a type binder only in the absence of
 * a nearer value. Use the ordinary binder identity for static lookup.
 * Excludes: skipping unreachable code
 * Resolve a type argument head through the ordinary imports and lexical scopes. Classify typefn,
 * comptime, condition and operators by identity. Resolve type-position calls to the value declaration
 * family only in a static argument context. A local homonym gets no language rules.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Links } from "../modules/links.js";
import type { Declarations } from "../bindings/members.js";
import { type Resolution } from "../modules/resolution.js";

export class Resolver {
    constructor(
        syntax: Syntax,
        declared: mut<Declarations>,
        links: Links,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ) {
        design();
    }

    run(this: mut<Resolver>): boolean {
        design();
    }

    late(this: mut<Resolver>, node: uint32, definition: uint32): boolean {
        design();
    }
}
