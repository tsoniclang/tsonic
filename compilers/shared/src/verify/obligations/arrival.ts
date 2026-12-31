import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type ListId, type ListRow, type Lists, noReleases } from "../places/lists.js";
import type { Subject, SubjectId } from "../state/subjects.js";

// The fields still owned, in declaration order. Each observed comparison
// identifies the flag set when the second occupant arrived after the first.
export class Remaining {
    private readonly fields: IdList<Subject>;
    private readonly sure: Uint32Vector;
    private earlier: PairIndex;
    private removed: Uint32Vector;
    private later: Uint32Vector;

    constructor(fields: owned<IdList<Subject>>, sure: owned<Uint32Vector>) {
        const count = fields.count();
        this.fields = move(fields);
        this.sure = move(sure);
        this.earlier = new PairIndex();
        this.removed = zeros(count);
        this.later = zeros(count);
    }

    before(this: mut<Remaining>, first: uint32, second: uint32, comparison: SubjectId): void {
        const prior = this.earlier.insert(first, second, comparison.position);
        if (prior === null) {
            const count = this.later.at(first);
            this.later.replace(first, count + 1);
        }
    }

    count(): uint32 {
        return this.fields.count();
    }
    field(position: uint32): SubjectId {
        return this.fields.at(position);
    }
    open(position: uint32): boolean {
        return this.removed.at(position) === 0;
    }

    latest(): uint32 | null {
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            if (this.open(i) && this.later.at(i) === 0) {
                return i;
            }
        }
        return null;
    }

    take(this: mut<Remaining>, lists: mut<Lists>, position: uint32): ListId {
        this.removed.replace(position, 1);
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            if (this.earlier.lookup(i, position) === null) {
                continue;
            }
            const count = this.later.at(i);
            this.later.replace(i, count - 1);
        }
        return lists.unfinished(this.fields.at(position), this.sure.at(position) === 0);
    }

    // Enter with a present candidate. A missing competitor cannot win,
    // regardless of the comparison left by its previous occupant.
    private candidate(lists: mut<Lists>, i: uint32, skip: ListId): ListId {
        const field = this.fields.at(i);
        let win = lists.unfinished(field, false);
        for (let j: uint32 = 0; j < this.count(); j += 1) {
            if (!this.open(j)) {
                continue;
            }
            const flag = this.earlier.lookup(i, j);
            if (flag === null) {
                continue;
            }
            const fixed = this.earlier.lookup(j, i) === null;
            const compare = fixed ? skip : lists.fork(new Id<Subject>(flag), skip, win);
            win = lists.fork(this.fields.at(j), compare, win);
        }
        return lists.fork(field, win, skip);
    }

    // Both orders share the owner steps. With only one occupant the
    // comparison can have either value. The absent owner skips its end.
    private pair(lists: mut<Lists>): ListId | null {
        let first: uint32 | null = null;
        let second: uint32 | null = null;
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            if (!this.open(i)) {
                continue;
            }
            if (first === null) {
                first = i;
            } else if (second === null) {
                second = i;
            } else {
                return null;
            }
        }
        if (first === null || second === null) {
            return null;
        }
        const flag = this.earlier.lookup(first, second);
        if (flag === null) {
            return null;
        }
        const a = lists.unfinished(this.field(first), this.sure.at(first) === 0);
        const b = lists.unfinished(this.field(second), this.sure.at(second) === 0);
        const newer = lists.append(b, a);
        const older = lists.append(a, b);
        return lists.fork(new Id<Subject>(flag), newer, older);
    }

    // Use the same decision graph after success and after a failed end.
    // The winner's presence flag is cleared before its release starts.
    rounds(lists: mut<Lists>, result: mut<IdList<ListRow>>): void {
        const pair = this.pair(lists);
        if (pair !== null) {
            result.append(pair);
            return;
        }
        let round = noReleases();
        for (let n = this.count(); n > 0; n -= 1) {
            if (this.open(n - 1)) {
                round = this.candidate(lists, n - 1, round);
            }
        }
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            if (this.open(i)) {
                result.append(round);
            }
        }
    }
}

export function ordered(lists: mut<Lists>, rest: owned<Remaining>): ListId {
    let result = new IdList<ListRow>();
    while (true) {
        const next = rest.latest();
        if (next === null) {
            break;
        }
        result.append(rest.take(lists, next));
    }
    rest.rounds(lists, result);
    return lists.join(move(result));
}
