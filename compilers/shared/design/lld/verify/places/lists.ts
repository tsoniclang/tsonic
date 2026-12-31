/** [lld]
 * Owns: Release steps and lists, each stored once. A list is a step in front of another list
 * Excludes: Their order
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { PlaceId } from "../../core/storage/place.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { SubjectId } from "../state/subjects.js";

export class OwnerStep implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly flagged: boolean;
    readonly construction: boolean;

    constructor(subject: SubjectId, flagged: boolean, construction: boolean) {
        design();
    }
}

export class PartStep implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly plain: boolean;

    constructor(place: PlaceId, plain: boolean) {
        design();
    }
}

export class ForkStep implements ImplicitlyCopyable {
    readonly flag: SubjectId;
    readonly first: ListId;
    readonly second: ListId;

    constructor(flag: SubjectId, first: ListId, second: ListId) {
        design();
    }
}

export type ListStep = OwnerStep | PartStep | ForkStep;

class ListRow implements ImplicitlyCopyable {
    readonly step: Id<ListStep> | null;
    readonly rest: Id<ListRow> | null;

    constructor(step: Id<ListStep> | null, rest: Id<ListRow> | null) {
        design();
    }
}

export type { ListRow };
export type ListId = Id<ListRow>;

export function noReleases(): ListId {
    design();
}

export class Lists {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(list: ListId): borrow<ListRow, this> {
        design();
    }
    steps(): uint32 {
        design();
    }
    step(id: Id<ListStep>): borrow<ListStep, this> {
        design();
    }

    owner(this: mut<Lists>, subject: SubjectId, flagged: boolean): ListId {
        design();
    }

    /** [lld] Intern an unfinished field separately from an end on an assembled owner with the same guard. */
    unfinished(this: mut<Lists>, subject: SubjectId, flagged: boolean): ListId {
        design();
    }

    part(this: mut<Lists>, place: PlaceId, plain: boolean): ListId {
        design();
    }

    fork(this: mut<Lists>, flag: SubjectId, first: ListId, second: ListId): ListId {
        design();
    }

    append(this: mut<Lists>, first: ListId, rest: ListId): ListId {
        design();
    }

    join(this: mut<Lists>, lists: owned<IdList<ListRow>>): ListId {
        design();
    }
}
