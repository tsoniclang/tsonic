import { Id } from "../base/id.js";
import { Error, type ImplicitlyCopyable } from "../platform/core.js";

// What can be true about a subject on the paths that reach a point. All states are named here, so an id is enough.
export class State implements ImplicitlyCopyable {
    constructor() {}
}

export type StateId = Id<State>;

export function empty(): StateId { return new Id<State>(0); }
export function full(): StateId { return new Id<State>(1); }
export function maybe(): StateId { return new Id<State>(2); }
// The slot holds an object that is not complete yet. Its fields have states of their own.
export function unfinished(): StateId { return new Id<State>(3); }
// For two fields: on some path the first one arrived before the second one.
export function possible(): StateId { return new Id<State>(4); }
// There is a value, and it is in an arm of its union that owes nothing.
export function idle(): StateId { return new Id<State>(5); }
// On some path there is no value, and on the others it is idle.
export function spent(): StateId { return new Id<State>(6); }

// On every path there is a value.
export function whole(state: StateId): boolean { return state.same(full()) || state.same(idle()); }

// Nothing has to be finished or released, on any path.
export function settled(state: StateId): boolean { return state.same(empty()) || state.same(idle()) || state.same(spent()); }

// On some path there is a value.
export function present(state: StateId): boolean { return !state.same(empty()); }

// The union of the possible cases.
export function joined(left: StateId, right: StateId): StateId {
    if (left.same(right)) return left;
    if (!left.same(unfinished()) && !right.same(unfinished())) {
        if (settled(left) && settled(right)) return spent();
        return whole(left) && whole(right) ? full() : maybe();
    }
    // A constructor can return in a protected region while another path has not finished the object. A finished object is one
    // with all of its fields.
    const other = left.same(unfinished()) ? right : left;
    if (!other.same(full())) throw new Error("An unfinished object meets another state");
    return unfinished();
}
