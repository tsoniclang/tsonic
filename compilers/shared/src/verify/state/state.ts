import { Id } from "../../base/identity/id.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

// One subject only. Absence is a case, never the value of an unreachable
// point. A set of cases is the id itself. No id describes the other slots.
export class State implements ImplicitlyCopyable {
    constructor() {}
}

export type StateId = Id<State>;

const absent: uint32 = 1;
const noDuty: uint32 = 2;
const noFinish: uint32 = 4;
const declared: uint32 = 8;
const building: uint32 = 16;
const earlier: uint32 = 32;
const withdrawn: uint32 = 64;

export function empty(): StateId {
    return new Id<State>(absent);
}
// Both kinds of vacancy include absence. Only a consumed occupant
// witnesses an earlier installation when no live alternative remains.
export function vacated(): StateId {
    return new Id<State>(absent | withdrawn);
}

export function priorWrite(state: StateId): boolean {
    return (state.position & (noDuty | noFinish | declared | withdrawn)) !== 0;
}

export function idle(): StateId {
    return new Id<State>(noDuty);
}
export function loose(): StateId {
    return new Id<State>(noFinish);
}
export function full(): StateId {
    return new Id<State>(declared);
}
export function maybe(): StateId {
    return new Id<State>(absent | declared);
}
export function unfinished(): StateId {
    return new Id<State>(building);
}
// Arrival subjects carry the comparison only when both arrivals were observed.
export function possible(): StateId {
    return new Id<State>(earlier);
}

export function joined(one: StateId, two: StateId): StateId {
    return one.same(two) ? one : new Id<State>(one.position | two.position);
}

export function includes(state: StateId, part: StateId): boolean {
    return (state.position & part.position) === part.position;
}

export function whole(state: StateId): boolean {
    return (state.position & (absent | building | earlier)) === 0;
}
export function incomplete(state: StateId): boolean {
    return (state.position & building) !== 0;
}
export function settled(state: StateId): boolean {
    return (state.position & (declared | building | noFinish | earlier)) === 0;
}
export function lenient(state: StateId): boolean {
    return (state.position & (declared | building | earlier)) === 0;
}
export function present(state: StateId): boolean {
    return (state.position & (noDuty | noFinish | declared | building | earlier)) !== 0;
}
export function unsure(state: StateId): boolean {
    return present(state) && (state.position & absent) !== 0;
}

// Bounds on the duty of an occupied arm for a type test. These are not joins.
export function lesser(one: StateId, other: StateId): StateId {
    if (settled(one) || settled(other)) {
        return idle();
    }
    return lenient(one) || lenient(other) ? loose() : full();
}

export function greater(one: StateId, other: StateId): StateId {
    if (settled(one) && settled(other)) {
        return idle();
    }
    return lenient(one) && lenient(other) ? loose() : full();
}
