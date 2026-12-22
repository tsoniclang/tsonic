import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { PlaceId } from "../core/place.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../platform/core.js";
import type { SubjectId } from "./subjects.js";

// Releases a slot or a field. `flagged` is true if it is there only on some paths, and then its flag decides.
export class OwnerStep implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly flagged: boolean;

    constructor(subject: SubjectId, flagged: boolean) {
        this.subject = subject;
        this.flagged = flagged;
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

// A list is its last step and the list before it. The empty list has neither.
class ListRow implements ImplicitlyCopyable {
    readonly before: Id<ListRow> | null;
    readonly last: Id<ListStep> | null;

    constructor(before: Id<ListRow> | null, last: Id<ListStep> | null) {
        this.before = before;
        this.last = last;
    }
}

export type { ListRow };
export type ListId = Id<ListRow>;

export function noReleases(): ListId { return new Id<ListRow>(0); }

// Equal steps and equal lists have the same id.
export class Lists {
    private known: Arena<ListStep>;
    private rows: Arena<ListRow>;
    private owners: PairIndex;
    private parts: PairIndex;
    // By flag and first list, then by that row and the second list.
    private flags: PairIndex;
    private forks: PairIndex;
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

    count(): uint32 { return this.rows.count(); }
    steps(): uint32 { return this.known.count(); }
    step(id: Id<ListStep>): ListStep { return this.known.at(id); }

    private link(this: mut<Lists>, before: ListId, step: Id<ListStep>): ListId {
        const known = this.longer.lookup(before.position, step.position);
        if (known !== null) return new Id<ListRow>(known);
        const list = this.rows.add(new ListRow(before, step));
        this.longer.insert(before.position, step.position, list.position);
        return list;
    }

    // `known` is the position of an equal step.
    private add(this: mut<Lists>, before: ListId, known: uint32 | null, step: ListStep): ListId {
        const id = known === null ? this.known.add(step) : new Id<ListStep>(known);
        return this.link(before, id);
    }

    owner(this: mut<Lists>, before: ListId, subject: SubjectId, flagged: boolean): ListId {
        const next = this.known.count();
        const known = this.owners.insert(subject.position, flagged ? 1 : 0, next);
        return this.add(before, known, new OwnerStep(subject, flagged));
    }

    part(this: mut<Lists>, place: PlaceId, plain: boolean): ListId {
        const next = this.known.count();
        const known = this.parts.insert(place.position, 0, next);
        return this.add(noReleases(), known, new PartStep(place, plain));
    }

    fork(this: mut<Lists>, before: ListId, flag: SubjectId, first: ListId, second: ListId): ListId {
        if (first.same(second)) return this.append(before, first);
        const fresh = this.flags.count();
        const seen = this.flags.insert(flag.position, first.position, fresh);
        const pair = seen === null ? fresh : seen;
        const next = this.known.count();
        const known = this.forks.insert(pair, second.position, next);
        return this.add(before, known, new ForkStep(flag, first, second));
    }

    append(this: mut<Lists>, before: ListId, list: ListId): ListId {
        const steps = this.read(list);
        let result = before;
        for (let position: uint32 = 0; position < steps.count(); position += 1) {
            result = this.link(result, steps.at(position));
        }
        return result;
    }

    // The steps in their order.
    read(list: ListId): IdList<ListStep> {
        let result = new IdList<ListStep>();
        let at: ListRow = this.rows.at(list);
        while (at.before !== null && at.last !== null) {
            result.append(at.last);
            at = this.rows.at(at.before);
        }
        result.reverse();
        return move(result);
    }
}
