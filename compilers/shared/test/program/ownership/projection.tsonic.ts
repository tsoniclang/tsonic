import { Id } from "../../../src/base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import { Edge, wayCompleted } from "../../../src/core/bodies/edge.js";
import {
    Action,
    type ActionId,
    ByFlag,
    Conditional,
    EndRemaining,
    FirstStore,
    Flag,
    FlagChange,
    Install,
    Lose,
    Possible,
    RemainingParts,
    Replace,
    RunEnd,
    Select,
    Start,
    type StartId,
} from "../../../src/core/bodies/release.js";
import type { Child } from "../../../src/core/bodies/links.js";
import { Store, Update } from "../../../src/core/bodies/statements.js";
import { StatementRef } from "../../../src/core/bodies/structure.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { Value } from "../../../src/core/bodies/ways.js";
import { Cleanup } from "../../../src/core/storage/layout.js";
import { ScopeMark } from "../../../src/core/storage/marks.js";
import { Place } from "../../../src/core/storage/place.js";
import { is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { type List, rowAt, rowCount } from "../../../src/platform/list.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Actions, Flags, Initializations, type Retained } from "../../../src/program/targets/control/exits.js";
import { carriesWork } from "../../../src/program/targets/control/signals.js";
import { TypeRow } from "../../../src/types/rows/type-rows.js";

// Compare requests in their original domains. A place and a step at the same
// position in the body can require entirely different work.
function asked(list: List<Retained>, id: Retained): boolean {
    for (let i: uint32 = 0; i < rowCount(list); i += 1) {
        const x = rowAt(list, i);
        if (is<Id<Action>>(id) && is<Id<Action>>(x) && x.same(id)) {
            return true;
        }
        if (is<Id<RemainingParts>>(id) && is<Id<RemainingParts>>(x) && x.same(id)) {
            return true;
        }
        if (is<Id<Place>>(id) && is<Id<Place>>(x) && x.same(id)) {
            return true;
        }
        if (is<Id<TypeRow>>(id) && is<Id<TypeRow>>(x) && x.same(id)) {
            return true;
        }
    }
    return false;
}

function visible(program: Program, code: Verified, list: List<Retained>, id: ActionId): boolean {
    const action = code.action(id);
    if (is<Possible>(action.failure)) {
        return true;
    }
    const work = action.work;
    if (is<Install>(work)) {
        return true;
    }
    if (is<Select>(work)) {
        return false;
    }
    if (is<Lose>(work)) {
        const result = work.result;
        if (!is<Value>(result) || !result.mode.owned()) {
            return false;
        }
        return is<Cleanup>(program.cleanup(result.type)) || asked(list, result.type) || asked(list, id);
    }
    if (asked(list, id)) {
        return true;
    }
    if (is<RunEnd>(work)) {
        const end = code.release(work.step);
        if (asked(list, end.place) || asked(list, code.body.place(end.place).type)) {
            return true;
        }
        const supplier = code.end(end.place);
        return !end.plain && (supplier === null || supplier.closure !== null);
    }
    if (!is<EndRemaining>(work)) {
        return false;
    }
    const parts = code.remaining(work.parts);
    const type = code.body.slot(parts.source).type;
    return asked(list, work.parts) || asked(list, type) || is<Cleanup>(program.cleanup(type));
}

function mark(rows: mut<Uint32Vector>, pos: uint32): boolean {
    if (rows.at(pos) !== 0) {
        return false;
    }
    rows.replace(pos, 1);
    return true;
}

// Start at the normal edge of the write. A first store can contribute
// changes there only in the same wait and close, with one immediate
// installation and no separate store, failure or intervening end.
function sameContext(a: Start, b: Start): boolean {
    const w = a.waiting;
    const v = b.waiting;
    const c = a.closing;
    const d = b.closing;
    return (w === null ? v === null : v !== null && w.same(v)) && (c === null ? d === null : d !== null && c.same(d));
}

function installations(code: Verified, starts: mut<Uint32Vector>, actions: mut<Uint32Vector>): void {
    const tree = code.body.structure();
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const completed = code.start(id);
        const edge = completed.site;
        if (!is<Edge>(edge) || !edge.way.same(wayCompleted) || !is<Possible>(code.answer(id))) {
            continue;
        }
        const siblings = code.starts(edge.operation);
        for (let j: uint32 = 0; j < siblings.count; j += 1) {
            const other = code.at(siblings, j);
            const before = code.start(other);
            const site = before.site;
            if (!is<Replace>(site) || !sameContext(before, completed) || !is<FirstStore>(code.replaced(other))) {
                continue;
            }
            const answer = code.answer(other);
            if (!is<Possible>(answer) || code.exits(other).count !== 0) {
                continue;
            }
            const first = code.route(answer.route).first;
            if (first === null) {
                continue;
            }
            const step = code.action(first);
            const work = step.work;
            if (
                !is<Install>(work) ||
                !work.write.same(edge.operation) ||
                step.then !== null ||
                is<Possible>(step.failure)
            ) {
                continue;
            }
            const node = tree.link(site.write).point.node;
            if (
                is<StatementRef>(node) &&
                is<Store<Child> | Update<Child>>(rowAt(tree.statements, node.position).kind)
            ) {
                continue;
            }
            starts.replace(other.position, i + 1);
            actions.replace(first.position, i + 1);
        }
    }
}

// Compare the actual destination of each change and its original order
// within the entering snapshot, including a start and install joined there.
class ChangeOrder {
    private readonly starts: Uint32Vector;
    private readonly actions: Uint32Vector;
    private readonly order: Uint32Vector;

    constructor(code: Verified) {
        let starts = zeros(code.startCount());
        let actions = zeros(code.actionCount());
        installations(code, starts, actions);
        this.starts = move(starts);
        this.actions = move(actions);
        let order = zeros(code.changeCount());
        let index = code.changeCount();
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const run = code.action(new Id<Action>(i)).changes;
            for (let j: uint32 = 0; j < run.count; j += 1) {
                index += 1;
                order.replace(code.at(run, j).position, index);
            }
        }
        this.order = move(order);
    }

    owner(at: StartId | ActionId): StartId | ActionId {
        const to = is<Id<Start>>(at) ? this.starts.at(at.position) : this.actions.at(at.position);
        return to === 0 ? at : new Id<Start>(to - 1);
    }

    position(id: Id<FlagChange>): uint32 {
        const rank = this.order.at(id.position);
        return rank === 0 ? id.position : rank;
    }
}

// Revisit the original rows until no new obligation survives. This uses no
// target graph, no projection indices and no assumptions about action order.
class Expected {
    private readonly placements: ChangeOrder;
    private work: Uint32Vector;
    private suffix: Uint32Vector;
    private flags: Uint32Vector;
    private starts: Uint32Vector;

    constructor(program: Program, code: Verified, list: List<Retained>) {
        this.placements = new ChangeOrder(code);
        this.work = zeros(code.actionCount());
        this.suffix = zeros(code.actionCount());
        this.flags = zeros(code.flagCount());
        this.starts = zeros(code.startCount());
        // A replacement observes its old occupant before installation even
        // when the cleanup actions themselves have no need of that flag.
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            if (!is<Replace>(code.start(id).site) || !is<Possible>(code.answer(id))) {
                continue;
            }
            const prior = code.replaced(id);
            if (is<Conditional>(prior)) {
                this.flags.replace(prior.flag.position, 1);
            }
        }
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            if (visible(program, code, list, new Id<Action>(i))) {
                this.work.replace(i, 1);
            }
        }
        let changed = true;
        while (changed) {
            changed = this.steps(code);
            for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
                const id = new Id<FlagChange>(i);
                const change = code.change(id);
                if (!code.observed(id) || !this.read(change.flag)) {
                    continue;
                }
                const guard = change.unless;
                if (guard !== null && mark(this.flags, guard.position)) {
                    changed = true;
                }
                const at = this.placements.owner(change.at);
                if (is<Id<Action>>(at)) {
                    if (mark(this.suffix, at.position)) {
                        changed = true;
                    }
                } else if (is<Id<Start>>(at)) {
                    this.starts.replace(at.position, 1);
                }
            }
        }
    }

    private steps(this: mut<Expected>, code: Verified): boolean {
        let changed = false;
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const action = code.action(new Id<Action>(i));
            const work = action.work;
            if (is<Select>(work) && (this.needed(work.yes) || this.needed(work.no))) {
                if (mark(this.work, i)) {
                    changed = true;
                }
            }
            const keep = this.work.at(i) !== 0;
            if ((keep || this.needed(action.then)) && mark(this.suffix, i)) {
                changed = true;
            }
            if (!keep) {
                continue;
            }
            if (is<Select>(work) && mark(this.flags, work.flag.position)) {
                changed = true;
            }
            if (is<RunEnd>(work)) {
                const when = code.release(work.step).when;
                if (is<ByFlag>(when) && mark(this.flags, when.flag.position)) {
                    changed = true;
                }
            }
        }
        return changed;
    }

    needed(id: ActionId | null): boolean {
        return id !== null && this.suffix.at(id.position) !== 0;
    }
    read(id: Id<Flag>): boolean {
        return this.flags.at(id.position) !== 0;
    }

    check(code: Verified, actions: Actions, view: Flags): string | null {
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const id = new Id<Action>(i);
            if (actions.work(id) !== (this.work.at(i) !== 0)) {
                return "different retained action";
            }
            if (actions.fails(id) !== is<Possible>(code.action(id).failure)) {
                return "different failure";
            }
        }
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const answer = code.answer(id);
            // Guard changes are indexed even for an impossible start.
            // Only a possible departure can run them. Check the full
            // change index independently below, including impossible starts.
            const needed =
                is<Possible>(answer) && (this.starts.at(i) !== 0 || this.needed(code.route(answer.route).first));
            const visible = carriesWork(code, actions, id) || (is<Possible>(answer) && view.changes(id).count() !== 0);
            if (visible !== needed) {
                return "different work at start";
            }
        }
        if (!this.order(code, actions, view)) {
            return "different flag scope or order";
        }
        if (!this.changes(code, view)) {
            return "different guard or change order";
        }
        return null;
    }

    private order(code: Verified, actions: Actions, view: Flags): boolean {
        let positions = zeros(code.body.scopeCount());
        for (let i: uint32 = 0; i < code.flagCount(); i += 1) {
            const id = new Id<Flag>(i);
            if (actions.reads(id.position) !== this.read(id)) {
                return false;
            }
            if (!this.read(id)) {
                continue;
            }
            const scope = code.flag(id).scope;
            const index = positions.at(scope.position);
            const flags = view.flags(scope);
            if (index >= flags.count() || !flags.at(index).same(id)) {
                return false;
            }
            positions.replace(scope.position, index + 1);
        }
        for (let i: uint32 = 0; i < positions.count(); i += 1) {
            if (view.flags(new Id<ScopeMark>(i)).count() !== positions.at(i)) {
                return false;
            }
        }
        return true;
    }

    // Compute each change's rank from its peers. Guarded changes must see
    // the entering values even when an unconditional write clears a guard.
    private changes(code: Verified, view: Flags): boolean {
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            count += view.changes(new Id<Start>(i)).count();
        }
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            count += view.changes(new Id<Action>(i)).count();
        }
        let expected: uint32 = 0;
        for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
            const id = new Id<FlagChange>(i);
            const change = code.change(id);
            if (!code.observed(id) || !this.read(change.flag)) {
                continue;
            }
            expected += 1;
            const at = this.placements.owner(change.at);
            const rows = view.changes(at);
            let rank: uint32 = 0;
            for (let j: uint32 = 0; j < code.changeCount(); j += 1) {
                const other = new Id<FlagChange>(j);
                const peer = code.change(other);
                const point = this.placements.owner(peer.at);
                if (
                    is<Id<Start>>(at)
                        ? !is<Id<Start>>(point) || !point.same(at)
                        : !is<Id<Action>>(point) || !point.same(at)
                ) {
                    continue;
                }
                if (!code.observed(other) || !this.read(peer.flag)) {
                    continue;
                }
                const guarded = change.unless !== null;
                const earlier = this.placements.position(other) < this.placements.position(id);
                if ((peer.unless !== null) === guarded ? earlier : !guarded) {
                    rank += 1;
                }
            }
            if (rank >= rows.count() || !rows.at(rank).same(id)) {
                return false;
            }
        }
        return expected === count;
    }
}

// Individual proof actions, flags and remaining parts are below the
// binding-based target interface. Check their demand graph directly.
export function compareStorage(program: Program, code: Verified, list: List<Retained>): string | null {
    const expected = new Expected(program, code, list);
    const actions = new Actions(program, code, list, null);
    const flags = new Flags(code, actions, new Initializations(code));
    return expected.check(code, actions, flags);
}
