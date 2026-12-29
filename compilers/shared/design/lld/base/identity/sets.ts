/** [lld]
 * Data and work: `IdSets<Row>`: sorted sets of ids, each stored once, so equal sets have the same id
 * Excludes: changing a set
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import { Id } from "./id.js";
import { IdList } from "./list.js";

export class IdSet<Row> implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type SetId<Row> = Id<IdSet<Row>>;

export function noMembers<Row>(): SetId<Row> {
    design();
}

export class IdSets<Row> {
    constructor() {
        design();
    }

    count(set: SetId<Row>): uint32 {
        design();
    }
    at(set: SetId<Row>, position: uint32): Id<Row> {
        design();
    }

    contains(set: SetId<Row>, member: Id<Row>): boolean {
        design();
    }

    within(inner: SetId<Row>, outer: SetId<Row>): boolean {
        design();
    }

    intern(this: mut<IdSets<Row>>, members: IdList<Row>): SetId<Row> {
        design();
    }

    single(this: mut<IdSets<Row>>, member: Id<Row>): SetId<Row> {
        design();
    }

    add(this: mut<IdSets<Row>>, set: SetId<Row>, member: Id<Row>): SetId<Row> {
        design();
    }

    union(this: mut<IdSets<Row>>, left: SetId<Row>, right: SetId<Row>): SetId<Row> {
        design();
    }
}
