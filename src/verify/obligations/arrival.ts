import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { arrived } from "./holdings.js";
import type { ListId, ListRow, Lists } from "../places/lists.js";
import type { Holdings } from "../places/records.js";
import type { Subject, SubjectId, Subjects } from "../state/subjects.js";

class Pair implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly second: uint32;

    constructor(first: uint32, second: uint32) {
        this.first = first;
        this.second = second;
    }
}

// The fields that still have to be released, in order of declaration, and which of them can have arrived before which.
export class Remaining {
    private readonly fields: IdList<Subject>;
    // One if the field is there on every path.
    private sure: Uint32Vector;
    private open: Uint32Vector;
    // By first and second field, one if the first can have arrived before the second.
    private earlier: Uint32Vector;
    // How many open fields can have arrived after each one.
    private later: Uint32Vector;

    constructor(fields: owned<IdList<Subject>>, sure: owned<Uint32Vector>, open: owned<Uint32Vector>,
        earlier: owned<Uint32Vector>, later: owned<Uint32Vector>) {
        this.fields = move(fields);
        this.sure = move(sure);
        this.open = move(open);
        this.earlier = move(earlier);
        this.later = move(later);
    }

    count(): uint32 { return this.fields.count(); }
    field(position: uint32): SubjectId { return this.fields.at(position); }
    isSure(position: uint32): boolean { return this.sure.at(position) !== 0; }
    isOpen(position: uint32): boolean { return this.open.at(position) !== 0; }

    private before(first: uint32, second: uint32): boolean {
        return this.earlier.at(first * this.count() + second) !== 0;
    }

    copy(): Remaining {
        let fields = new IdList<Subject>();
        for (let position: uint32 = 0; position < this.count(); position += 1) fields.append(this.fields.at(position));
        return new Remaining(move(fields), copied(this.sure), copied(this.open), copied(this.earlier), copied(this.later));
    }

    // A field that nothing can have followed, the last one in order of declaration.
    latest(): uint32 | null {
        for (let position = this.count(); position > 0; position -= 1) {
            if (this.isOpen(position - 1) && this.later.at(position - 1) === 0) return position - 1;
        }
        return null;
    }

    first(): uint32 | null {
        for (let position: uint32 = 0; position < this.count(); position += 1) if (this.isOpen(position)) return position;
        return null;
    }

    // An open field that can have arrived after this one.
    private follower(first: uint32): uint32 {
        for (let second: uint32 = 0; second < this.count(); second += 1) {
            if (this.isOpen(second) && this.before(first, second)) return second;
        }
        throw new Error("Nothing arrived after this field");
    }

    // Every open field has a follower, so a walk along them comes to a cycle. Its first field that can be missing.
    onCycle(start: uint32): uint32 | null {
        let at = start;
        for (let steps = this.count(); steps > 0; steps -= 1) at = this.follower(at);
        const entry = at;
        let least: uint32 | null = null;
        while (true) {
            if (!this.isSure(at) && (least === null || at < least)) least = at;
            at = this.follower(at);
            if (at === entry) return least;
        }
    }

    // Two fields that arrived in both orders. A closed field is in no such pair.
    conflict(): Pair | null {
        for (let first: uint32 = 0; first < this.count(); first += 1) {
            for (let second = first + 1; second < this.count(); second += 1) {
                if (this.before(first, second) && this.before(second, first)) return new Pair(first, second);
            }
        }
        return null;
    }

    remove(this: mut<Remaining>, position: uint32): void {
        this.open.replace(position, 0);
        for (let first: uint32 = 0; first < this.fields.count(); first += 1) {
            if (this.before(first, position)) this.follow(first);
        }
    }

    exclude(this: mut<Remaining>, first: uint32, second: uint32): void {
        this.earlier.replace(first * this.fields.count() + second, 0);
        this.follow(first);
    }

    // One field less can have arrived after this one.
    private follow(this: mut<Remaining>, first: uint32): void {
        const count = this.later.at(first);
        this.later.replace(first, count - 1);
    }

    require(this: mut<Remaining>, position: uint32): void { this.sure.replace(position, 1); }
}

function copied(values: Uint32Vector): Uint32Vector {
    let result = new Uint32Vector(0xffff_ffff);
    for (let position: uint32 = 0; position < values.count(); position += 1) result.append(values.at(position));
    return move(result);
}

export function remaining(subjects: Subjects, held: Holdings, fields: owned<IdList<Subject>>, sure: owned<Uint32Vector>): Remaining {
    const count = fields.count();
    let open = new Uint32Vector(0xffff_ffff);
    let earlier = new Uint32Vector(0xffff_ffff);
    let later = new Uint32Vector(0xffff_ffff);
    for (let first: uint32 = 0; first < count; first += 1) {
        let followers: uint32 = 0;
        for (let second: uint32 = 0; second < count; second += 1) {
            const before = first !== second && arrived(subjects, held, fields.at(first), fields.at(second));
            earlier.append(before ? 1 : 0);
            if (before) followers += 1;
        }
        open.append(1);
        later.append(followers);
    }
    return new Remaining(move(fields), move(sure), move(open), move(earlier), move(later));
}

// The fields in reverse order of arrival. Null if the work is refused.
export function ordered(subjects: Subjects, lists: mut<Lists>, rest: owned<Remaining>, site: Span,
    reports: mut<Reports>): ListId | null {
    let list = new IdList<ListRow>();
    while (true) {
        if (!reports.admitWork(chargeFlow, rest.count(), site)) return null;
        const next = rest.latest();
        if (next !== null) {
            list.append(lists.owner(rest.field(next), !rest.isSure(next)));
            rest.remove(next);
            continue;
        }
        const start = rest.first();
        if (start === null) return lists.join(move(list));
        if (!reports.admitWork(chargeFlow, rest.count() * rest.count(), site)) return null;
        let other = rest.copy();
        const pair = rest.conflict();
        const unsure = pair === null ? rest.onCycle(start) : null;
        let flag: SubjectId | null = null;
        if (pair !== null) {
            // The flag says that the second field came after the first one.
            flag = subjects.knownArrival(rest.field(pair.first), rest.field(pair.second));
            rest.exclude(pair.second, pair.first);
            other.exclude(pair.first, pair.second);
        } else if (unsure !== null) {
            flag = rest.field(unsure);
            rest.require(unsure);
            other.remove(unsure);
        }
        if (flag === null) {
            declared(lists, list, rest);
            return lists.join(move(list));
        }
        const first = ordered(subjects, lists, move(rest), site, reports);
        const second = first === null ? null : ordered(subjects, lists, move(other), site, reports);
        if (first === null || second === null) return null;
        list.append(lists.fork(flag, first, second));
        return lists.join(move(list));
    }
}

// All of these fields are there and each arrived before another one. No path does that, so any complete list is right.
function declared(lists: mut<Lists>, list: mut<IdList<ListRow>>, rest: Remaining): void {
    for (let position = rest.count(); position > 0; position -= 1) {
        if (rest.isOpen(position - 1)) list.append(lists.owner(rest.field(position - 1), false));
    }
}
