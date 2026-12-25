import { Table } from "../../base/identity/table.js";
import { Id } from "../../base/identity/id.js";
import type { Block } from "../../core/storage/block.js";
import { type EdgeWay, wayCompleted } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { FlagId } from "../../core/bodies/release.js";
import { Cursor } from "../../core/bodies/walk.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, replaceRow, rowAt, rowCount } from "../../platform/list.js";
import { Calculation } from "../../types/domains/arithmetic.js";
import { type Activity, type Departure, Draining, InScope, Steps } from "./activity.js";
import { Flags } from "./flags.js";
import { type CodeId, codeOf, Frame, instanceOf } from "./frame.js";
import { Memory } from "./memory.js";
import { Trail } from "./outcome.js";
import type { Source } from "./source.js";
import { type ErrorValue, type ObjectId, type TrailId, TrailMark } from "./value.js";

// One evaluation. It keeps everything between two calls of `run` and no loan of the program.
export class Machine {
    memory: Memory;
    calculation: Calculation;
    departure: Departure | null;
    // The operation of the last body that runs, or whose edge releases something.
    current: OperationId | null;
    private flags: Flags;
    private frames: List<Frame>;
    private activities: List<Activity>;
    private trails: Table<TrailMark, Trail>;

    constructor() {
        this.memory = new Memory();
        this.calculation = new Calculation();
        this.departure = null;
        this.current = null;
        this.flags = new Flags();
        this.frames = createList<Frame>();
        this.activities = createList<Activity>();
        this.trails = new Table<TrailMark, Trail>();
    }

    started(): boolean { return rowCount(this.activities) !== 0; }

    top(): Activity { return rowAt(this.activities, rowCount(this.activities) - 1); }
    push(this: mut<Machine>, activity: Activity): void { appendRow(this.activities, activity); }
    pop(this: mut<Machine>): Activity { return popRow(this.activities); }
    replace(this: mut<Machine>, activity: Activity): void {
        const last = rowCount(this.activities) - 1;
        replaceRow(this.activities, last, activity);
    }

    frame(): Frame { return rowAt(this.frames, rowCount(this.frames) - 1); }
    depth(): uint32 { return rowCount(this.frames); }

    // The operation that runs now calls a body.
    enter(this: mut<Machine>, source: Source, code: CodeId, slots: ObjectId, environment: ObjectId | null): void {
        const flags = this.flags.enter(code, codeOf(source, code).facts);
        appendRow(this.frames, new Frame(code, slots, environment, flags, this.current));
        this.current = null;
    }

    leave(this: mut<Machine>): void {
        const frame = popRow(this.frames);
        this.flags.leave(frame);
        this.current = frame.caller;
    }

    isSet(flag: FlagId): boolean { return this.flags.isSet(this.frame(), flag); }

    clear(this: mut<Machine>, flag: FlagId): void {
        const frame = this.frame();
        this.flags.clear(frame, flag);
    }

    // Control enters a scope of the running body.
    open(this: mut<Machine>, scope: ScopeId, body: Block): void {
        const frame = this.frame();
        this.flags.open(frame, scope);
        this.push(new InScope(scope, body));
        this.push(new Steps(new Cursor(body, 0)));
    }

    // Control goes over an edge of the running body.
    pass(this: mut<Machine>, operation: OperationId, way: EdgeWay): void {
        const frame = this.frame();
        this.flags.pass(frame, operation, way);
    }

    // The operation at the last cursor is complete.
    advance(this: mut<Machine>, source: Source): void {
        const steps = this.top();
        if (!is<Steps>(steps)) throw new Error("No operation is open");
        const operation = steps.cursor.current(codeOf(source, this.frame().code).body);
        if (operation === null) throw new Error("The block has ended");
        this.pass(operation, wayCompleted);
        this.replace(new Steps(steps.cursor.next()));
    }

    // The list of releases that runs now gets the error of one of them.
    blame(this: mut<Machine>, error: ErrorValue): void {
        for (let position = rowCount(this.activities); position > 0; position -= 1) {
            const row: Activity = rowAt(this.activities, position - 1);
            if (!is<Draining>(row)) continue;
            const blamed = new Draining(row.list, row.then, error);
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
            if (operation === null) throw new Error("A body without a current operation");
            if (position === this.depth()) trail.instance = instanceOf(source, frame.code);
            trail.add(codeOf(source, frame.code).body.rows.operations.at(operation).origin);
            operation = frame.caller;
        }
        const id = new Id<TrailMark>(this.trails.count());
        this.trails.append(move(trail));
        return id;
    }

    trail(id: TrailId): borrow<Trail, this> { return this.trails.at(id); }
}
