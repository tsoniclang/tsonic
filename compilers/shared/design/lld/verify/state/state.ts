/** [lld]
 * Owns: `Empty`, `Full`, `Maybe`, `Unfinished`, `Idle`, `Loose`, `Spent`, `Left`, and how two of them are joined
 * Excludes: Subjects
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";

export class State implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type StateId = Id<State>;

export function empty(): StateId {
    design();
}
export function idle(): StateId {
    design();
}
export function loose(): StateId {
    design();
}
export function full(): StateId {
    design();
}
export function maybe(): StateId {
    design();
}
export function unfinished(): StateId {
    design();
}
export function possible(): StateId {
    design();
}

export function joined(one: StateId, two: StateId): StateId {
    design();
}

export function includes(state: StateId, part: StateId): boolean {
    design();
}

export function whole(state: StateId): boolean {
    design();
}
export function incomplete(state: StateId): boolean {
    design();
}
export function settled(state: StateId): boolean {
    design();
}
export function lenient(state: StateId): boolean {
    design();
}
export function present(state: StateId): boolean {
    design();
}
export function unsure(state: StateId): boolean {
    design();
}

export function lesser(one: StateId, other: StateId): StateId {
    design();
}

export function greater(one: StateId, other: StateId): StateId {
    design();
}
