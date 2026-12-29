import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import { Id } from "./id.js";
import { IdList } from "./list.js";
import { PairIndex } from "./pair-index.js";
import { Uint32Vector } from "./uint32-vector.js";

// A set of ids. The members are in ascending order.
export class IdSet<Row> implements ImplicitlyCopyable {
    constructor() {}
}

export type SetId<Row> = Id<IdSet<Row>>;

export function noMembers<Row>(): SetId<Row> {
    return new Id<IdSet<Row>>(0);
}

// Each set is stored once.
export class IdSets<Row> {
    private members: IdList<Row>;
    private starts: Uint32Vector;
    // A path through these pairs of node and member leads to the node of a set. The empty set is node 0.
    private steps: PairIndex;
    // One more than the set of each node, or zero.
    private ends: Uint32Vector;

    constructor() {
        this.members = new IdList<Row>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.steps = new PairIndex();
        this.ends = new Uint32Vector(0xffff_ffff);
        this.starts.append(0);
        this.starts.append(0);
        this.ends.append(1);
    }

    count(set: SetId<Row>): uint32 {
        return this.starts.at(set.position + 1) - this.starts.at(set.position);
    }
    at(set: SetId<Row>, position: uint32): Id<Row> {
        return this.members.at(this.starts.at(set.position) + position);
    }

    contains(set: SetId<Row>, member: Id<Row>): boolean {
        let low = this.starts.at(set.position);
        let high = this.starts.at(set.position + 1);
        while (low < high) {
            const middle = low + (high - low) / 2;
            const found = this.members.at(middle).position;
            if (found === member.position) {
                return true;
            }
            if (found < member.position) {
                low = middle + 1;
            } else {
                high = middle;
            }
        }
        return false;
    }

    // Whether every member of the first set is in the second one.
    within(inner: SetId<Row>, outer: SetId<Row>): boolean {
        if (inner.same(outer)) {
            return true;
        }
        for (let position: uint32 = 0; position < this.count(inner); position += 1) {
            if (!this.contains(outer, this.at(inner, position))) {
                return false;
            }
        }
        return true;
    }

    private step(this: mut<IdSets<Row>>, node: uint32, member: Id<Row>): uint32 {
        const next = this.ends.count();
        const known = this.steps.insert(node, member.position, next);
        if (known === null) {
            this.ends.append(0);
        }
        return known ?? next;
    }

    // Makes a set of the members after the last start.
    private close(this: mut<IdSets<Row>>, node: uint32): SetId<Row> {
        const set = this.starts.count() - 1;
        this.starts.append(this.members.count());
        this.ends.replace(node, set + 1);
        return new Id<IdSet<Row>>(set);
    }

    // The members have to be in ascending order.
    intern(this: mut<IdSets<Row>>, members: IdList<Row>): SetId<Row> {
        let node: uint32 = 0;
        for (let position: uint32 = 0; position < members.count(); position += 1) {
            node = this.step(node, members.at(position));
        }
        const end = this.ends.at(node);
        if (end !== 0) {
            return new Id<IdSet<Row>>(end - 1);
        }
        for (let position: uint32 = 0; position < members.count(); position += 1) {
            this.members.append(members.at(position));
        }
        return this.close(node);
    }

    single(this: mut<IdSets<Row>>, member: Id<Row>): SetId<Row> {
        const node = this.step(0, member);
        const end = this.ends.at(node);
        if (end !== 0) {
            return new Id<IdSet<Row>>(end - 1);
        }
        this.members.append(member);
        return this.close(node);
    }

    add(this: mut<IdSets<Row>>, set: SetId<Row>, member: Id<Row>): SetId<Row> {
        if (this.contains(set, member)) {
            return set;
        }
        const other = this.single(member);
        return this.union(set, other);
    }

    union(this: mut<IdSets<Row>>, left: SetId<Row>, right: SetId<Row>): SetId<Row> {
        if (left.same(right) || this.count(right) === 0) {
            return left;
        }
        if (this.count(left) === 0) {
            return right;
        }
        let members = new IdList<Row>();
        let first: uint32 = 0;
        let second: uint32 = 0;
        while (first < this.count(left) || second < this.count(right)) {
            const before =
                second === this.count(right) ||
                (first < this.count(left) && this.at(left, first).position <= this.at(right, second).position);
            const next = before ? this.at(left, first) : this.at(right, second);
            if (first < this.count(left) && this.at(left, first).same(next)) {
                first += 1;
            }
            if (second < this.count(right) && this.at(right, second).same(next)) {
                second += 1;
            }
            members.append(next);
        }
        return this.intern(members);
    }
}
