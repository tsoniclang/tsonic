/** [lld]
 * Owns: Group starts by the checked destinations they share
 * Excludes: Inferring destinations from cleanups
 */

import { design } from "../../../design.js";
import { IdList } from "../../../base/identity/list.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { BlockId } from "../../../core/bodies/ways.js";
import { Start, type StartId } from "../../../core/bodies/release.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { type borrow, type mut, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import { Outline } from "../../rows/outline.js";
import { type Case } from "./cases.js";
import type { Actions } from "./exits.js";
import type { Flags } from "./flags.js";

export class Region {
    readonly block: BlockId;
    first: uint32;
    after: uint32;
    exits: IdList<Start>;
    cases: List<Case>;

    constructor(block: BlockId, count: uint32) {
        design();
    }

    cover(this: mut<Region>, outline: Outline, start: Start): void {
        design();
    }
}

export class Regions {
    constructor(code: Verified, actions: Actions, flags: Flags) {
        design();
    }

    matters(id: StartId): boolean {
        design();
    }

    at(scope: ScopeId): borrow<Region | null, this> {
        design();
    }
}
