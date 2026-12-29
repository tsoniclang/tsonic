import { Table } from "../../base/identity/table.js";
import { Id } from "../../base/identity/id.js";
import type { Block } from "../../core/storage/block.js";
import { Edge, wayCompleted } from "../../core/bodies/edge.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import {
    type ActionId,
    type FlagId,
    Conditional,
    Occupied,
    type Start,
    type Site,
    EnterBody,
    Empty,
    Replace,
    Shorten,
    FailedEnd,
    type WaitingId,
    type StartId,
    Possible,
} from "../../core/bodies/release.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Raising } from "../../core/bodies/ways.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, replaceRow, rowAt, rowCount } from "../../platform/list.js";
import { Calculation } from "../../types/domains/arithmetic.js";
import {
    type Activity,
    Calling,
    Departure,
    type Detached,
    Draining,
    Held,
    Hooked,
    InFinalizer,
    InLoop,
    InScope,
    Requested,
    Steps,
} from "./activity.js";
import { Flags } from "./flags.js";
import { type CodeId, codeOf, Frame, instanceOf } from "./frame.js";
import { Memory } from "./memory.js";
import { Trail } from "./outcome.js";
import type { Source } from "./source.js";
import { plainCell, type ErrorValue, type ObjectId, type TrailId, TrailMark } from "./value.js";

function matches(actual: Site, wanted: Site): boolean {
    if (is<Edge>(actual)) {
        return is<Edge>(wanted) && actual.same(wanted);
    }
    if (is<Empty>(actual)) {
        return is<Empty>(wanted) && actual.block.same(wanted.block);
    }
    if (is<FailedEnd>(actual)) {
        return is<FailedEnd>(wanted) && actual.action.same(wanted.action);
    }
    if (is<Replace>(actual)) {
        return is<Replace>(wanted) && actual.write.same(wanted.write);
    }
    if (is<Shorten>(actual)) {
        return is<Shorten>(wanted) && actual.call.same(wanted.call);
    }
    return is<EnterBody>(actual) && is<EnterBody>(wanted);
}

// One evaluation. It keeps everything between two calls of `run` and no loan of the program.
export class Machine {
    memory: Memory;
    calculation: Calculation;
    // The operation of the last body that runs, or whose edge releases something.
    current: OperationId | null;
    private flags: Flags;
    private frames: List<Frame>;
    private activities: List<Activity>;
    private trails: Table<TrailMark, Trail>;

    constructor() {
        this.memory = new Memory();
        this.calculation = new Calculation();
        this.current = null;
        this.flags = new Flags();
        this.frames = createList<Frame>();
        this.activities = createList<Activity>();
        this.trails = new Table<TrailMark, Trail>();
    }

    started(): boolean {
        return rowCount(this.activities) !== 0;
    }

    top(): Activity {
        return rowAt(this.activities, rowCount(this.activities) - 1);
    }
    push(this: mut<Machine>, activity: Activity): void {
        appendRow(this.activities, activity);
    }
    pop(this: mut<Machine>): Activity {
        return popRow(this.activities);
    }
    replace(this: mut<Machine>, activity: Activity): void {
        const last = rowCount(this.activities) - 1;
        replaceRow(this.activities, last, activity);
    }

    frame(): Frame {
        return rowAt(this.frames, rowCount(this.frames) - 1);
    }
    depth(): uint32 {
        return rowCount(this.frames);
    }

    // The operation that runs now calls a body.
    enter(this: mut<Machine>, source: Source, code: CodeId, slots: ObjectId, environment: ObjectId | null): void {
        const flags = this.flags.enter(code, codeOf(source, code));
        appendRow(this.frames, new Frame(code, slots, environment, flags, this.current));
        this.current = null;
    }

    leave(this: mut<Machine>): void {
        const frame = popRow(this.frames);
        this.flags.leave(frame);
        this.current = frame.caller;
    }

    isSet(flag: FlagId): boolean {
        return this.flags.isSet(this.frame(), flag);
    }

    // Control enters a scope of the running body.
    open(this: mut<Machine>, scope: ScopeId, body: Block): void {
        const frame = this.frame();
        this.flags.open(frame, scope);
        this.push(new InScope(scope, body));
    }

    private scope(): ScopeId {
        for (let i = rowCount(this.activities); i > 0; i -= 1) {
            const activity: Activity = rowAt(this.activities, i - 1);
            if (is<InScope>(activity)) {
                return activity.mark;
            }
        }
        throw new Error("Missing scope");
    }

    waiting(): WaitingId | null {
        for (let i = rowCount(this.activities); i > 0; i -= 1) {
            const activity: Activity = rowAt(this.activities, i - 1);
            if (is<InFinalizer>(activity)) {
                return activity.waiting;
            }
            if (is<Calling>(activity) || is<Hooked>(activity) || is<Requested>(activity)) {
                break;
            }
        }
        return null;
    }

    traversal(this: mut<Machine>, next: boolean): uint32 {
        for (let i = rowCount(this.activities); i > 0; i -= 1) {
            const phase: Activity = rowAt(this.activities, i - 1);
            if (!is<InLoop>(phase)) {
                continue;
            }
            if (next) {
                replaceRow<Activity>(this.activities, i - 1, new InLoop(phase.loop, phase.part, phase.cursor + 1));
            }
            return phase.cursor;
        }
        throw new Error("Missing traversal loop");
    }

    pass(this: mut<Machine>, site: StartId | ActionId): void {
        const frame = this.frame();
        this.flags.pass(frame, site);
    }

    private candidates(code: Verified, at: Site): Run<Start, VerifiedPool> {
        if (is<Edge>(at)) {
            return code.starts(at.operation);
        }
        if (is<Replace>(at)) {
            return code.starts(at.write);
        }
        if (is<Shorten>(at)) {
            return code.starts(at.call);
        }
        if (is<FailedEnd>(at)) {
            return code.boundaries(code.action(at.action).scope);
        }
        return code.boundaries(is<EnterBody>(at) ? rootScope() : this.scope());
    }

    find(code: Verified, at: Site): Departure {
        const ids = this.candidates(code, at);
        const active = this.waiting();
        for (let i: uint32 = 0; i < ids.count; i += 1) {
            const id = code.at(ids, i);
            const row = code.start(id);
            if (row.closing !== null || !matches(row.site, at)) {
                continue;
            }
            const waiting = row.waiting;
            if (waiting === null ? active !== null : active === null || !waiting.same(active)) {
                continue;
            }
            const answer = code.answer(id);
            if (!is<Possible>(answer)) {
                throw new Error("Impossible evaluation start");
            }
            return new Departure(id, answer.route);
        }
        throw new Error("Missing evaluation start");
    }

    depart(this: mut<Machine>, code: Verified, at: Site, detached: Detached | null, error: ErrorValue | null): void {
        const departure = this.find(code, at);
        const route = code.route(departure.route);
        const reason = route.reason;
        if (error !== null) {
            if (!is<Raising>(reason)) {
                throw new Error("Error without destination slot");
            }
            const slots = this.frame().slots;
            this.memory.write(slots, reason.error.position, plainCell(error));
        }
        let held: Detached | null = detached;
        if (is<Replace>(at)) {
            if (!is<Held>(detached)) {
                throw new Error("Missing replacement operands");
            }
            let old = code.replaced(departure.start);
            while (is<Conditional>(old)) {
                old = code.replacement(this.isSet(old.flag) ? old.yes : old.no);
            }
            held = new Held(detached.place, detached.value, is<Occupied>(old) ? old.parts : null);
        }
        this.pass(departure.start);
        this.push(new Draining(departure, route.first, 0, held, null));
    }

    advance(this: mut<Machine>, source: Source): void {
        const steps = this.top();
        if (!is<Steps>(steps)) {
            throw new Error("No operation is open");
        }
        const code = codeOf(source, this.frame().code);
        const operation = steps.cursor.current(code.body);
        if (operation === null) {
            throw new Error("The block has ended");
        }
        this.depart(code, new Edge(operation, wayCompleted), null, null);
    }

    // The list of releases that runs now gets the error of one of them.
    blame(this: mut<Machine>, error: ErrorValue): void {
        for (let position = rowCount(this.activities); position > 0; position -= 1) {
            const row: Activity = rowAt(this.activities, position - 1);
            if (!is<Draining>(row)) {
                continue;
            }
            const blamed = new Draining(row.departure, row.action, row.cursor, row.detached, error);
            replaceRow<Activity>(this.activities, position - 1, blamed);
            return;
        }
        throw new Error("No release is running");
    }

    // The current operation and the calls that led to it.
    keepTrail(this: mut<Machine>, source: Source): TrailId {
        let trail = new Trail();
        let operation = this.current;
        for (let position = this.depth(); position > 0; position -= 1) {
            const frame = rowAt(this.frames, position - 1);
            if (operation === null) {
                throw new Error("A body without a current operation");
            }
            if (position === this.depth()) {
                trail.instance = instanceOf(source, frame.code);
            }
            trail.add(codeOf(source, frame.code).body.rows.operations.at(operation).origin);
            operation = frame.caller;
        }
        const id = new Id<TrailMark>(this.trails.count());
        this.trails.append(move(trail));
        return id;
    }

    trail(id: TrailId): borrow<Trail, this> {
        return this.trails.at(id);
    }
}
