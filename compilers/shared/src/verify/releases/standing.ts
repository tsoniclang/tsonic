import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { OrderedPositions } from "../../base/order/order.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { ScopeId, ScopeMark } from "../../core/storage/marks.js";
import { type Slot, type SlotId } from "../../core/storage/slot.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { stateOf } from "../obligations/holdings.js";
import { type ListId, type ListRow, noReleases } from "../places/lists.js";
import type { Holdings, Records } from "../places/records.js";
import { admitted, contribution, given, type Request, terminal } from "./release.js";
import { returnOf } from "../state/returns.js";
import type { Scopes } from "../state/scopes.js";
import { incomplete, present } from "../state/state.js";
import type { SubjectId } from "../state/subjects.js";

// The owners of one scope that contribute to its list, from the last one in the order of release to the first one.
class Chain {
    // Their positions in the order of release, and the list from each one to the end of the scope.
    private ranks: Uint32Vector;
    private lists: IdList<ListRow>;
    // The positions of those that have to be looked at.
    pending: Uint32Vector;

    constructor() {
        this.ranks = new Uint32Vector(0xffff_ffff);
        this.lists = new IdList<ListRow>();
        this.pending = new Uint32Vector(0xffff_ffff);
    }

    whole(): ListId {
        const count = this.lists.count();
        return count === 0 ? noReleases() : this.lists.at(count - 1);
    }

    push(this: mut<Chain>, rank: uint32, list: ListId): void {
        this.ranks.append(rank);
        this.lists.append(list);
    }

    // Takes out the owners before this position. The first one in the order of release comes first.
    cut(this: mut<Chain>, end: uint32): Uint32Vector {
        let result = new Uint32Vector(0xffff_ffff);
        while (this.ranks.count() !== 0 && this.ranks.at(this.ranks.count() - 1) < end) {
            this.lists.pop();
            result.append(this.ranks.pop());
        }
        return move(result);
    }
}

function sorted(ranks: Uint32Vector): Uint32Vector {
    const count = ranks.count();
    let result = new Uint32Vector(count);
    if (count === 1) {
        result.append(ranks.at(0));
    }
    if (count < 2) {
        return move(result);
    }
    // Each owner is pending once. The two runs compare distinct ranks in this scope.
    const order = new OrderedPositions(count, (first, second) => (ranks.at(first) < ranks.at(second) ? -1 : 1));
    for (let position: uint32 = 0; position < count; position += 1) {
        result.append(ranks.at(order.at(position)));
    }
    return move(result);
}

const pending: uint32 = 1;
const wasPresent: uint32 = 2;

// What each scope releases now. Only the owners whose state has changed are looked at again.
export class Standing {
    // One more than the position of each slot in the order of release of its scope, or zero if it has no release.
    private ranks: Uint32Vector;
    // A present owner can contribute nothing. Keep its previous presence
    // independently of the list, alongside the pending bit.
    private pieces: IdList<ListRow>;
    private status: Uint32Vector;
    // One more than the chain for each scope, or zero until its first pending owner.
    private numbers: Uint32Vector;
    private chains: List<Chain>;
    // The length of the log of the facts when it was read the last time.
    private seen: uint32;

    constructor(body: Body, scopes: Scopes) {
        const slots = body.rows.slots.count();
        this.ranks = zeros(slots);
        this.pieces = new IdList<ListRow>();
        this.status = zeros(slots);
        this.numbers = zeros(body.rows.scopes.count());
        this.chains = createList<Chain>();
        this.seen = 0;
        for (let slot: uint32 = 0; slot < slots; slot += 1) {
            this.pieces.append(noReleases());
        }
        for (let position: uint32 = 0; position < body.rows.scopes.count(); position += 1) {
            const count = scopes.ownerCount(new Id<ScopeMark>(position));
            for (let rank: uint32 = 0; rank < count; rank += 1) {
                this.ranks.replace(scopes.owner(new Id<ScopeMark>(position), rank).position, rank + 1);
            }
        }
    }

    private ask(this: mut<Standing>, slot: SlotId, scope: ScopeId): void {
        const rank = this.ranks.at(slot.position);
        const status = this.status.at(slot.position);
        if (rank === 0 || (status & pending) !== 0) {
            return;
        }
        this.status.replace(slot.position, status | pending);
        if (this.numbers.at(scope.position) === 0) {
            appendRow(this.chains, new Chain());
            this.numbers.replace(scope.position, rowCount(this.chains));
        }
        let chain: mut<Chain> = editRow(this.chains, this.numbers.at(scope.position) - 1);
        chain.pending.append(rank - 1);
    }

    // What has changed since the last time.
    private follow(this: mut<Standing>, records: Records, held: Holdings): void {
        for (let position = this.seen; position < held.logged(); position += 1) {
            const slot = records.subjects.root(held.loggedAt(position).key);
            this.ask(slot, records.body.rows.slots.at(slot).scope);
        }
        this.seen = held.logged();
    }

    // The contribution of one owner. An owner that is there and gives a finding, or depends on the edge, is looked at each time.
    private look(
        this: mut<Standing>,
        records: mut<Records>,
        held: Holdings,
        subject: SubjectId,
        call: mut<Request>,
    ): ListId | null {
        const slot = new Id<Slot>(subject.position);
        const state = stateOf(records.subjects, held, subject);
        if (!present(state)) {
            if ((this.status.at(slot.position) & wasPresent) !== 0 && !admitted(records, 1, call)) {
                return null;
            }
            this.status.replace(slot.position, 0);
            return noReleases();
        }
        if (!admitted(records, 1 + records.subjects.parts(subject), call)) {
            return null;
        }
        this.status.replace(slot.position, wasPresent);
        // A displaced result has its own loss after the ordinary list.
        const exit = call.failedEnd ? returnOf(records.body, call.edge.operation) : null;
        const lost = exit !== null && exit.value !== null && exit.value.same(slot);
        const own =
            lost || given(records, subject, call.edge) ? noReleases() : contribution(records, held, subject, call);
        if (own === null) {
            return null;
        }
        const varies = own.same(noReleases()) || incomplete(state) || terminal(records, subject);
        if (varies) {
            this.ask(slot, call.scope);
        }
        return own;
    }

    // What the scope releases if control goes out of it by the edge. Null if the work is refused.
    departing(this: mut<Standing>, records: mut<Records>, held: Holdings, call: mut<Request>): ListId | null {
        this.follow(records, held);
        const scope = call.scope;
        const number = this.numbers.at(scope.position);
        if (number === 0) {
            return noReleases();
        }
        const looked = sorted(rowAt(this.chains, number - 1).pending);
        let chain: mut<Chain> = editRow(this.chains, number - 1);
        chain.pending.clear();
        // One more than the last position with another contribution.
        let end: uint32 = 0;
        for (let position: uint32 = 0; position < looked.count(); position += 1) {
            const rank = looked.at(position);
            const subject = records.scopes.owner(scope, rank);
            const own = this.look(records, held, subject, call);
            if (own === null) {
                return null;
            }
            if (own.same(this.pieces.at(subject.position))) {
                continue;
            }
            this.pieces.replace(subject.position, own);
            end = rank + 1;
        }
        if (end !== 0 && !this.rebuild(records, looked, end, call)) {
            return null;
        }
        return rowAt(this.chains, number - 1).whole();
    }

    // Makes the lists before this position again. Both lists of positions begin with the first one in the order of release.
    private rebuild(
        this: mut<Standing>,
        records: mut<Records>,
        looked: Uint32Vector,
        end: uint32,
        call: mut<Request>,
    ): boolean {
        let chain: mut<Chain> = editRow(this.chains, this.numbers.at(call.scope.position) - 1);
        const old = chain.cut(end);
        let list = chain.whole();
        let first = old.count();
        let second = looked.count();
        let work: uint32 = 0;
        while (first !== 0 || second !== 0) {
            const known: uint32 = first === 0 ? 0 : old.at(first - 1) + 1;
            const other: uint32 = second === 0 ? 0 : looked.at(second - 1) + 1;
            const next = known > other ? known : other;
            if (known === next) {
                first -= 1;
            }
            if (other === next) {
                second -= 1;
            }
            if (next > end) {
                continue;
            }
            const rank = next - 1;
            const subject = records.scopes.owner(call.scope, rank);
            const piece = this.pieces.at(subject.position);
            if (piece.same(noReleases())) {
                continue;
            }
            list = records.lists.append(piece, list);
            chain.push(rank, list);
            work += 1;
        }
        return admitted(records, work, call);
    }
}
