/** [lld]
 * Owns: Check ordered uses, backing, access and lifetime evidence against the actual operations and actions
 * Require each use in the arena to be claimed once in the order of its operation or action.
 * Excludes: Solving loan constraints
 */

import { design } from "../../design.js";
import type { Conditions } from "../places/conditions.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type ActionId, type Site } from "../../core/bodies/release.js";
import { type Verified } from "../../core/bodies/verified.js";
import { type Proof } from "../../core/bodies/ways.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type mut, type uint32 } from "../../platform/core.js";

export function validProof(checked: Verified, id: OperationId, site: Site, proof: Proof): boolean {
    design();
}

export function hasExclusions(code: Verified): boolean {
    design();
}

export function validExclusions(code: Verified, conditions: Conditions): boolean {
    design();
}

export function validShortening(code: Verified, id: OperationId, first: ActionId | null): boolean {
    design();
}

export function validOldPart(code: Verified, id: OperationId, first: ActionId | null): boolean {
    design();
}

export class Blocks {
    loops: Uint32Vector;
    scope: Uint32Vector;
    outer: Uint32Vector;
    parent: Uint32Vector;
    arm: Uint32Vector;
    enclosing: Uint32Vector;
    sibling: Uint32Vector;

    constructor(blocks: uint32, operations: uint32, loops: uint32, scopes: uint32) {
        design();
    }

    check(this: mut<Blocks>, checked: Verified): boolean {
        design();
    }
}

export function validIntervals(code: Verified, blocks: Blocks): boolean {
    design();
}

export function validEvidence(checked: Verified): boolean {
    design();
}
