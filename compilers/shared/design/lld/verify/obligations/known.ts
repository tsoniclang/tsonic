/** [lld]
 * Owns: What is known about a value that an operation puts into another place, also about the fields of an object, and
 *   what stays known of a place that somebody else can write
 * Excludes: The state of the walk
 */

import { design } from "../../design.js";
import type { Operation } from "../../core/operations/operation.js";
import type { PlaceId } from "../../core/storage/place.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type Duty } from "../state/evidence.js";
import type { Holdings, Records } from "../places/records.js";
import { type StateId } from "../state/state.js";
import { type SubjectId } from "../state/subjects.js";

export function allowed(duty: Duty): StateId {
    design();
}

export function rouse(records: mut<Records>, held: mut<Holdings>, place: PlaceId): void {
    design();
}

export class Known {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    read(this: mut<Known>, records: mut<Records>, held: Holdings, row: Operation): void {
        design();
    }

    put(records: mut<Records>, held: mut<Holdings>, target: SubjectId): void {
        design();
    }
}
