/** [lld]
 * Data and work: Declared capabilities, plain storage, copy, drop and finish eligibility
 * Mark unconditional Send and Sync declarations. Still validate every ordinary claim.
 * Excludes: computing cleanup
 * Project recognized ownership, plain and thread leaves out of the shared scoped domain. Trusted
 * class claims still follow their declaration rules. Collect pending checks for open applications
 * without adding a second rights table.
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { CopyRequirement } from "../../types/relations/relations.js";
import { type Kind } from "../../types/domains/domains.js";
import { type PassingMode } from "../../types/rows/type-rows.js";
import { PlainCapability, ThreadCapability } from "../../names/declarations/standard.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import { type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Types } from "../../types/formation/formation.js";
import { ThreadBounds, ThreadClaim } from "./threads.js";

type Requirement = CopyRequirement | PlainCapability | ThreadCapability;

export class Claim {
    readonly owner: uint32;
    readonly name: NodeId;
    readonly requirement: Requirement;

    constructor(owner: uint32, name: NodeId, requirement: Requirement) {
        design();
    }
}

export function declareCapabilities(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): List<Claim> | null {
    design();
}

// An external class promising Clone without Copy must supply a checked [operators.clone]
// even when unused. Only a class of the program can derive an explicit clone from its fields.
export function checkCapabilities(
    bindings: Bindings,
    bounds: ThreadBounds,
    claims: List<Claim>,
    demands: mut<List<ThreadClaim>>,
    reports: mut<Reports>,
): boolean {
    design();
}

export class ResourceMethod {
    constructor(declaration: DeclarationId, receiver: PassingMode, result: Kind) {
        design();
    }

    check(bindings: Bindings, hooks: mut<PairIndex>, reports: mut<Reports>): boolean {
        design();
    }
}
