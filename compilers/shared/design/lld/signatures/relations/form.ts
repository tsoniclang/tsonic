/** [lld]
 * Compare paired open signatures before private use and for every unused declaration.
 * Use the ordinary callable relation for computation and the receiver convention for devices.
 * Owns: compares a file of a target with the file for all targets
 * Compare exported quotation constants by the entire typed arrow and its signature.
 * Excludes: choosing the file, runtime values
 * Compare the recursive input kinds, normalize the two sets of predicates under the same arbitrary
 * inputs, then require implication in the promised direction. No separate scalar mask comparison or
 * parameter lookup. Pair by signature before considering the residual demands.
 * Compare structural demands one required field at a time. Use the ordinary
 * guaranteed field of the common subject, comparing its type through the
 * declaration correspondence of these files. Grouping fields in separate
 * conjuncts does not alter the promise. Leave residual demands to proof.
 * A corresponding premise is already enough. For each unmatched demand project
 * its binder onto the common file's arbitrary parameters and ask the same
 * proof entry used for an application. Never use the target file's premises.
 * Complete this work before accepting a common, device or native match.
 */

import { design } from "../../design.js";
import type { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Family } from "../../names/declarations/symbol.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../contracts/completed.js";
import { Sides } from "./counterpart.js";

export function publicMember(bindings: Bindings, id: DeclarationId): boolean {
    design();
}

export class Forms {
    constructor(reports: mut<Reports>) {
        design();
    }

    native(this: mut<Forms>): void {
        design();
    }

    parameters(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        design();
    }

    // [lld] Release the read view of the two signatures before forming the projections.
    // [lld] Locate the first excluded input at the implementation and relate the common declaration.
    excluded(this: mut<Forms>, bindings: Bindings, headers: mut<Headers>): Finding | null {
        design();
    }

    device(this: mut<Forms>, sides: Sides, method: DeclarationId, body: DeclarationId, place: boolean): boolean {
        design();
    }

    callable(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        design();
    }

    member(sides: Sides, owner: DeclarationId, id: DeclarationId): Family | null {
        design();
    }

    file(this: mut<Forms>, sides: Sides, form: uint32): void {
        design();
    }

    mentioned(this: mut<Forms>, sides: Sides): void {
        design();
    }
}

export function checkPairedBody(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    body: DeclarationId,
    device: boolean,
    reports: mut<Reports>,
): boolean {
    design();
}

export function checkPairedBodies(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}

export function compareForms(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}
