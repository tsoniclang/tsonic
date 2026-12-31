import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { PlaceId } from "../../core/storage/place.js";
import { type borrow, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { SubjectId } from "../state/subjects.js";

// Releases a slot or a field. `flagged` is true if it is there only on some paths, and then its flag decides.
export class OwnerStep implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly flagged: boolean;
    readonly construction: boolean;

    constructor(subject: SubjectId, flagged: boolean, construction: boolean) {
        this.subject = subject;
        this.flagged = flagged;
        this.construction = construction;
    }
}

// Releases a part that has no state of its own, before a write to it.
export class PartStep implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly plain: boolean;

    constructor(place: PlaceId, plain: boolean) {
        this.place = place;
        this.plain = plain;
    }
}

// The flag of a subject decides between two lists.
export class ForkStep implements ImplicitlyCopyable {
    readonly flag: SubjectId;
    readonly first: ListId;
    readonly second: ListId;

    constructor(flag: SubjectId, first: ListId, second: ListId) {
        this.flag = flag;
        this.first = first;
        this.second = second;
    }
}

export type ListStep = OwnerStep | PartStep | ForkStep;

// A list is its first step and the list after it. The empty list has neither.
class ListRow implements ImplicitlyCopyable {
    readonly step: Id<ListStep> | null;
    readonly rest: Id<ListRow> | null;

    constructor(step: Id<ListStep> | null, rest: Id<ListRow> | null) {
        this.step = step;
        this.rest = rest;
    }
}

export type { ListRow };
export type ListId = Id<ListRow>;

export function noReleases(): ListId {
    return new Id<ListRow>(0);
}

// Equal steps and equal lists have the same id. The steps are in the order in which the releases run.
export class Lists {
    private known: Arena<ListStep>;
    private rows: Arena<ListRow>;
    private owners: PairIndex;
    private parts: PairIndex;
    // By flag and first list, then by that row and the second list.
    private flags: PairIndex;
    private forks: PairIndex;
    // By step and the list after it.
    private longer: PairIndex;

    constructor() {
        let rows = new Arena<ListRow>();
        rows.add(new ListRow(null, null));
        this.known = new Arena<ListStep>();
        this.rows = move(rows);
        this.owners = new PairIndex();
        this.parts = new PairIndex();
        this.flags = new PairIndex();
        this.forks = new PairIndex();
        this.longer = new PairIndex();
    }

    count(): uint32 {
        return this.rows.count();
    }
    at(list: ListId): borrow<ListRow, this> {
        return this.rows.at(list);
    }
    steps(): uint32 {
        return this.known.count();
    }
    step(id: Id<ListStep>): borrow<ListStep, this> {
        return this.known.at(id);
    }

    private link(this: mut<Lists>, step: Id<ListStep>, rest: ListId): ListId {
        const known = this.longer.lookup(step.position, rest.position);
        if (known !== null) {
            return new Id<ListRow>(known);
        }
        const list = this.rows.add(new ListRow(step, rest));
        this.longer.insert(step.position, rest.position, list.position);
        return list;
    }

    // The list with this step only. `known` is the position of an equal step.
    private single(this: mut<Lists>, known: uint32 | null, step: ListStep): ListId {
        const id = known === null ? this.known.add(step) : new Id<ListStep>(known);
        return this.link(id, noReleases());
    }

    owner(this: mut<Lists>, subject: SubjectId, flagged: boolean): ListId {
        return this.release(subject, flagged, false);
    }

    unfinished(this: mut<Lists>, subject: SubjectId, flagged: boolean): ListId {
        return this.release(subject, flagged, true);
    }

    private release(this: mut<Lists>, subject: SubjectId, flagged: boolean, construction: boolean): ListId {
        const conditional: uint32 = flagged ? 1 : 0;
        const known = this.owners.insert(
            subject.position,
            construction ? conditional + 2 : conditional,
            this.known.count(),
        );
        return this.single(known, new OwnerStep(subject, flagged, construction));
    }

    part(this: mut<Lists>, place: PlaceId, plain: boolean): ListId {
        const next = this.known.count();
        const known = this.parts.insert(place.position, plain ? 1 : 0, next);
        return this.single(known, new PartStep(place, plain));
    }

    fork(this: mut<Lists>, flag: SubjectId, first: ListId, second: ListId): ListId {
        if (first.same(second)) {
            return first;
        }
        const fresh = this.flags.count();
        const seen = this.flags.insert(flag.position, first.position, fresh);
        const pair = seen === null ? fresh : seen;
        const next = this.known.count();
        const known = this.forks.insert(pair, second.position, next);
        return this.single(known, new ForkStep(flag, first, second));
    }

    // All steps of the first list, and then the second list.
    append(this: mut<Lists>, first: ListId, rest: ListId): ListId {
        if (first.same(noReleases())) {
            return rest;
        }
        if (rest.same(noReleases())) {
            return first;
        }
        let steps = new IdList<ListStep>();
        let at: ListRow = this.rows.at(first);
        while (at.step !== null && at.rest !== null) {
            steps.append(at.step);
            at = this.rows.at(at.rest);
        }
        let result = rest;
        while (steps.count() !== 0) {
            const step = steps.pop();
            result = this.link(step, result);
        }
        return result;
    }

    // The lists one after another.
    join(this: mut<Lists>, lists: owned<IdList<ListRow>>): ListId {
        let result = noReleases();
        while (lists.count() !== 0) {
            const list = lists.pop();
            result = this.append(list, result);
        }
        return result;
    }
}
