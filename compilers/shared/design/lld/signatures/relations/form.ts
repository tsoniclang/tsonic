/** [lld]
 * Owns: compares a file of a target with the file for all targets
 * Compare exported quotation constants by the entire typed arrow and its signature.
 * Excludes: choosing the file, runtime values
 * Compare the recursive input kinds, normalize the two sets of predicates under the same arbitrary
 * inputs, then require implication in the promised direction. No separate scalar mask comparison or
 * parameter lookup.
 */

import { design } from "../../design.js";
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

export function bindDeviceBodies(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}

export function compareForms(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
    design();
}
