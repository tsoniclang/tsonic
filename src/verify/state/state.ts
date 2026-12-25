import { Id } from "../../base/identity/id.js";
import { Error, type ImplicitlyCopyable } from "../../platform/core.js";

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
// There is a value, and it is in an arm of its union that nobody has to finish.
export function loose(): StateId { return new Id<State>(7); }
// On some path there is no value, and on the others it is loose.
export function left(): StateId { return new Id<State>(8); }

// On every path there is a value.
export function whole(state: StateId): boolean { return state.same(full()) || state.same(idle()) || state.same(loose()); }

// Nothing has to be finished or released, on any path.
export function settled(state: StateId): boolean { return state.same(empty()) || state.same(idle()) || state.same(spent()); }

// On no path somebody has to finish the value, whatever its type is.
export function lenient(state: StateId): boolean { return settled(state) || state.same(loose()) || state.same(left()); }

// On some path there is a value.
export function present(state: StateId): boolean { return !state.same(empty()); }

// On some path there is a value, and on another one there is none.
export function unsure(state: StateId): boolean { return state.same(maybe()) || state.same(spent()) || state.same(left()); }

// The one of two values that needs less, or more.
export function lesser(one: StateId, other: StateId): StateId {
    if (settled(one) || settled(other)) return idle();
    return lenient(one) || lenient(other) ? loose() : full();
}
export function greater(one: StateId, other: StateId): StateId {
    if (settled(one) && settled(other)) return idle();
    return lenient(one) && lenient(other) ? loose() : full();
}

// The union of the possible cases.
export function joined(one: StateId, two: StateId): StateId {
    if (one.same(two)) return one;
    if (!one.same(unfinished()) && !two.same(unfinished())) {
        const most = greater(one, two);
        if (whole(one) && whole(two)) return most;
        return most.same(idle()) ? spent() : most.same(loose()) ? left() : maybe();
    }
    // A constructor can return in a protected region while another path has not finished the object. A finished object is one
    // with all of its fields.
    const other = one.same(unfinished()) ? two : one;
    if (!other.same(full())) throw new Error("An unfinished object meets another state");
    return unfinished();
}
