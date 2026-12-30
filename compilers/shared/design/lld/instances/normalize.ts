/** [lld]
 * Owns: Restore canonical tests, steps and conversions for closed unions
 * Excludes: Ownership decisions
 */

import { design } from "../design.js";
import type { BodyRows } from "../core/bodies/body.js";
import { InterfaceBuild, Widen } from "../core/operations/build.js";
import { Test } from "../core/operations/compute.js";
import { Place } from "../core/storage/place.js";
import { Write } from "../core/operations/transfer.js";
import { type mut } from "../platform/core.js";
import type { Relocation } from "./relocate.js";
import type { SharedFields } from "./shared-fields.js";

/** [lld] Expand the single closed partition of this test. Predicate decisions already became ordinary
 * patterns during retention. Do not ask for proof or reconstruct a constraint here. */
export function test(fields: SharedFields, map: Relocation, row: Test, rows: mut<BodyRows>): Test {
    design();
}

export function place(map: Relocation, fields: SharedFields, row: Place, rows: mut<BodyRows>): Place {
    design();
}

export function widen(map: Relocation, row: Widen, rows: mut<BodyRows>): Widen | Write {
    design();
}

export function build(map: Relocation, row: InterfaceBuild, rows: mut<BodyRows>): InterfaceBuild | Write {
    design();
}
