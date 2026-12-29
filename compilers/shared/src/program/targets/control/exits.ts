import type { Body } from "../../../core/bodies/body.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import {
    Action,
    type ActionId,
    ByFlag,
    EndRemaining,
    Install,
    Lose,
    RemainingParts,
    type RemainingPartsId,
    RunEnd,
    Select,
    type Work,
    FlagChange,
    Possible,
} from "../../../core/bodies/release.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { Value } from "../../../core/bodies/ways.js";
import { Cleanup } from "../../../core/storage/layout.js";
import { Place, type PlaceId } from "../../../core/storage/place.js";
import { type borrow, invalidRange, is, type mut, type uint32 } from "../../../platform/core.js";
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import { TypeRow, type TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";

export type Retained = TypeId | PlaceId | RemainingPartsId | ActionId;

function position(id: Retained): uint32 {
    if (is<Id<TypeRow>>(id)) {
        return id.position;
    }
    if (is<Id<Place>>(id)) {
        return id.position;
    }
    if (is<Id<RemainingParts>>(id)) {
        return id.position;
    }
    return id.position;
}

function domain(id: Retained): uint32 {
    if (is<Id<TypeRow>>(id)) {
        return 0;
    }
    if (is<Id<Place>>(id)) {
        return 1;
    }
    return is<Id<RemainingParts>>(id) ? 2 : 3;
}

// Only an end with a type-level effect lost from this selection can be shortened.
function ended(code: Verified, work: Work): TypeId | null {
    if (is<RunEnd>(work)) {
        return code.facts.releases.at(work.step).type;
    }
    if (is<EndRemaining>(work)) {
        return code.body.slot(code.remaining(work.parts).source).type;
    }
    if (!is<Lose>(work)) {
        return null;
    }
    const result = work.result;
    return is<Value>(result) && result.mode.owned() ? result.type : null;
}

class Storage {
    private keys: PairIndex;

    constructor(program: Program, code: Verified, kept: List<Retained>) {
        this.keys = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(kept); i += 1) {
            const id = rowAt(kept, i);
            const count = is<Id<TypeRow>>(id)
                ? program.types.count()
                : is<Id<Place>>(id)
                  ? code.body.placeCount()
                  : is<Id<RemainingParts>>(id)
                    ? code.remainingCount()
                    : code.actionCount();
            if (position(id) >= count) {
                invalidRange("Invalid retained id");
            }
            this.keys.insert(domain(id), position(id), 1);
        }
    }

    has(id: Retained): boolean {
        return this.keys.lookup(domain(id), position(id)) !== null;
    }

    retained(code: Verified, id: ActionId, work: Work): boolean {
        if (is<RunEnd>(work)) {
            const step = code.facts.releases.at(work.step);
            return this.has(id) || this.has(step.type) || this.has(step.place);
        }
        if (is<EndRemaining>(work)) {
            const parts = code.remaining(work.parts);
            return this.has(id) || this.has(work.parts) || this.has(code.body.slot(parts.source).type);
        }
        if (is<Lose>(work)) {
            const result = work.result;
            return is<Value>(result) && result.mode.owned() && (this.has(id) || this.has(result.type));
        }
        return false;
    }
}

function required(program: Program, code: Verified, work: Work, omitted: boolean, selected: Facts | null): boolean {
    if (is<Install>(work)) {
        return true;
    }
    if (omitted) {
        return false;
    }
    if (is<RunEnd>(work)) {
        const step = code.facts.releases.at(work.step);
        if (step.plain) {
            return false;
        }
        const supplier = code.end(step.place);
        if (supplier === null) {
            return true;
        }
        const closure = supplier.closure;
        if (closure === null) {
            return false;
        }
        if (selected === null || selected.contents.hasExplicitHook(step.type)) {
            return true;
        }
        const body: borrow<Body> = program.closure(closure).code.body;
        for (let i: uint32 = 0; i < body.captures.count; i += 1) {
            const captured = body.slot(body.at(body.captures, i));
            if (captured.content.owned() && selected.ends.visible(captured.type)) {
                return true;
            }
        }
        return false;
    }
    const type = ended(code, work);
    return type !== null && is<Cleanup>(program.cleanup(type));
}

// One graph propagates demand for native work, the effects of each
// suffix and flag reads. A retained change in an otherwise empty arm
// can itself make its selecting bit necessary.
export class Actions {
    private needed: Uint32Vector;
    private failing: Uint32Vector;
    private requiredWork: Uint32Vector;
    private n: uint32;

    constructor(program: Program, code: Verified, kept: List<Retained>, selected: Facts | null) {
        const n = code.facts.actions.count();
        this.n = n;
        this.needed = zeros(n + n + code.facts.flags.count());
        this.failing = zeros(n);
        this.requiredWork = zeros(n);
        const storage = new Storage(program, code, kept);
        let graph = new Graph(this.needed.count());
        for (let i: uint32 = 0; i < n; i += 1) {
            const id = new Id<Action>(i);
            const action = code.facts.actions.at(id);
            const type = selected === null ? null : ended(code, action.work);
            const omitted =
                selected !== null && type !== null && selected.contents.visible(type) && !selected.ends.visible(type);
            const total =
                selected !== null &&
                type !== null &&
                selected.contents.throws(type) &&
                !selected.failures.release(type);
            if (is<Possible>(action.failure) && !total) {
                this.failing.replace(i, 1);
            }
            if (this.fails(id) || required(program, code, action.work, omitted, selected)) {
                this.requiredWork.replace(i, 1);
            }
            if (this.semantic(id) || storage.retained(code, id, action.work)) {
                this.needed.replace(i, 1);
            }
            this.connect(graph, code, id);
        }
        for (let i: uint32 = 0; i < code.facts.changes.count(); i += 1) {
            const change = code.facts.changes.at(new Id<FlagChange>(i));
            const guard = change.unless;
            const at = change.at;
            const from = n + n + change.flag.position;
            if (guard !== null) {
                graph.connect(from, n + n + guard.position);
            }
            if (is<Id<Action>>(at)) {
                graph.connect(from, n + at.position);
            }
        }
        graph.spread(this.needed);
    }

    private connect(graph: mut<Graph>, code: Verified, id: ActionId): void {
        const action = code.facts.actions.at(id);
        const work = action.work;
        const at = id.position;
        const n = this.n;
        graph.connect(at, n + at);
        const next = action.then;
        if (next !== null) {
            graph.connect(n + next.position, n + at);
        }
        if (is<RunEnd>(work)) {
            const when = code.facts.releases.at(work.step).when;
            if (is<ByFlag>(when)) {
                graph.connect(at, n + n + when.flag.position);
            }
        } else if (is<Select>(work)) {
            const yes = work.yes;
            const no = work.no;
            if (yes !== null) {
                graph.connect(n + yes.position, at);
            }
            if (no !== null) {
                graph.connect(n + no.position, at);
            }
            graph.connect(at, n + n + work.flag.position);
        }
    }

    private index(id: ActionId): uint32 {
        if (id.position >= this.n) {
            invalidRange("Action outside the projected body");
        }
        return id.position;
    }

    semantic(id: ActionId): boolean {
        return this.requiredWork.at(this.index(id)) !== 0;
    }
    work(id: ActionId): boolean {
        return this.needed.at(this.index(id)) !== 0;
    }
    fails(id: ActionId): boolean {
        return this.failing.at(id.position) !== 0;
    }
    suffix(id: ActionId): boolean {
        return this.needed.at(this.n + this.index(id)) !== 0;
    }
    reads(flag: uint32): boolean {
        return this.needed.at(this.n + this.n + flag) !== 0;
    }
}
