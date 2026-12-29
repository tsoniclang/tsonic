/** [lld]
 * Owns: Project the verified starts and their actions for a writer
 * Excludes: Deciding control
 */

import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import { type ActionId, type Flag, type FlagChange, type FlagId, type StartId } from "../../../core/bodies/release.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { type borrow, type uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Selection } from "../selection/selection.js";
import { type Retained } from "./exits.js";
import { type Region } from "./regions.js";

export type { Retained };

export function wholeEnd(code: Verified, id: ActionId): SlotId | null {
    design();
}

export class Projection {
    constructor(program: Program, scope: BodyList | Selection, body: uint32, retained: List<Retained>) {
        design();
    }

    work(id: ActionId): boolean {
        design();
    }
    fails(id: ActionId): boolean {
        design();
    }
    matters(id: StartId): boolean {
        design();
    }
    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        design();
    }
    reads(id: FlagId): boolean {
        design();
    }
    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        design();
    }
    region(scope: ScopeId): borrow<Region | null, this> {
        design();
    }
}

export function project(
    program: Program,
    scope: BodyList | Selection,
    body: uint32,
    retained: List<Retained>,
): Projection {
    design();
}
