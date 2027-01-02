import type { Definitions } from "@program/targets/definitions";
/** [lld]
 * Owns: Choose iterative release helpers within selected type groups only.
 * An owned Block with an open element participates in the release plan through the element ended by its owner. Include its typed step in the same family closure as a direct field.
 * Excludes: Recomputing the selected set or traversing a proof body.
 */

import type { Selection } from "@program/targets/publication/select";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { mut, uint32 } from "@platform/core";
import { design } from "../../design.js";
import type { DemandIndex } from "@program/rows/demand";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Releasing } from "./release.js";

export function insideOf(program: Program, type: TypeId): TypeId | null {
    design();
}

class FamilySteps {
    classes: Uint32Vector;
    records: Uint32Vector;
    constructor(program: Program) {
        design();
    }
}

/** [lld] Close the step set over generic classes and the open patterns of records at the same fixed point as containers and captures. An executor, an existing step, or a step behind an owned open field selects the family. Only applications with planned ends receive numbers. */
function families(
    program: Program,
    releasing: Releasing,
    source: Definitions,
    marks: mut<Uint32Vector>,
    selected: mut<FamilySteps>,
): boolean {
    design();
}

export class Steps {
    constructor(program: Program, releasing: Releasing, selection: Selection, source: Definitions) {
        design();
    }

    at(type: TypeId): uint32 | null {
        design();
    }

    any(): boolean {
        design();
    }
}

export function releaseMethod(program: Program, releasing: Releasing, demand: DemandIndex, type: TypeId): boolean {
    design();
}

/** [lld] Use Selection.environment for every selected closure. If one capture needs stepped release, include the other owned captures that require planned release to preserve field order, including a device closure without a host routine. */
function beside(program: Program, releasing: Releasing, selection: Selection, marks: mut<Uint32Vector>): boolean {
    design();
}
