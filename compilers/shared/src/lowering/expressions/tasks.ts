import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { CopyTarget } from "../../core/operations/call.js";
import { unary } from "../frame/invocation.js";
import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { Slot } from "../../core/storage/slot.js";
import { ProofOnly, Observe, type Point } from "../../core/bodies/structure.js";
import type { Block } from "../../core/storage/block.js";
import type { Taken } from "../../core/storage/place.js";
import { Error, is, move, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { appendRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { kindAbsence, kindNever, lengthVaries } from "../../types/domains/domains.js";
import {
    type PassingMode,
    mutablePassing,
    ownedPassing,
    readPassing,
    type TypeId,
} from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    Element,
    Present,
    Projection,
    Transfer,
    Choice,
    type ExpressionId,
    type TypedExpression,
    View,
} from "../../typing/rows/expressions.js";
import { type Fill, Snapshot } from "./arrays.js";
import { takePresent } from "./coalesce.js";
import { ArrayPin, arrayPath, needsPin } from "../places/pins.js";
import { rootOf, Segment, through } from "../places/places.js";
import { deliver, explicit, viewed } from "../places/transfers.js";
import { Fork } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";
import { widen } from "../places/unions.js";
import { stored } from "../values/values.js";

export class Visit implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly mode: PassingMode | null;

    readonly statement: boolean;
    readonly invoked: boolean;
    readonly tested: boolean;

    static test(id: ExpressionId): Visit {
        return new Visit(id, ownedPassing, false, false, true);
    }

    static value(id: ExpressionId, mode: PassingMode | null): Visit {
        return new Visit(id, mode, false, false, false);
    }

    // Join only the function value. Each selected arm lends its own
    // function with the access established by typing for that arm.
    static callee(rows: TypedRows, id: ExpressionId, exclusive: boolean): Visit {
        const choice = is<Choice>(rows.expressions.at(id).meaning);
        const mode = exclusive && !choice ? mutablePassing : readPassing;
        return new Visit(id, mode, false, choice, false);
    }

    constructor(id: ExpressionId, mode: PassingMode | null, statement: boolean, invoked: boolean, tested: boolean) {
        this.tested = tested;
        this.invoked = invoked;
        this.statement = statement;
        this.id = id;
        this.mode = mode;
    }
}

export class Finish implements ImplicitlyCopyable {
    readonly visit: Visit;

    constructor(visit: Visit) {
        this.visit = visit;
    }
}

export class Fallback implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly child: ExpressionId;
    readonly widenTo: TypeId | null;

    constructor(visit: Visit, child: ExpressionId, widenTo: TypeId | null) {
        this.visit = visit;
        this.child = child;
        this.widenTo = widenTo;
    }
}

export class Arm implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly fork: Fork;
    readonly yes: Block | null;
    readonly acquire: Point | null;
    readonly selection: Selection | null;

    constructor(visit: Visit, fork: Fork, yes: Block | null, selection: Selection | null, acquire: Point | null) {
        this.selection = selection;
        this.visit = visit;
        this.fork = fork;
        this.yes = yes;
        this.acquire = acquire;
    }
}

export class Project implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly path: Segment;
    readonly transfer: Transfer | null;

    constructor(visit: Visit, path: Segment, transfer: Transfer | null) {
        this.visit = visit;
        this.path = path;
        this.transfer = transfer;
    }

    finish(frame: mut<Frame>, rows: TypedRows, root: Taken | null, segments: Arena<Segment>): Taken | null {
        if (!is<Id<Slot>>(root)) {
            return root;
        }
        const place = this.path.place(frame, rows, root, segments);
        const row = rows.expressions.at(this.path.leaf);
        const node = row.node;
        const stored = frame.builder.rows.places.at(place).type;
        const transfer = this.transfer;
        if (transfer !== null) {
            const call = rows.expressions.at(this.visit.id).node;
            const destination = this.path.next === null ? row.type : rows.expressions.at(this.visit.id).type;
            if (!transfer.moving && !stored.same(destination)) {
                // The excluded arms of a narrowed place need not even support Clone.
                const loan = viewed(frame, node, place, readPassing, destination).slot;
                const source = widen(frame, row, stored, destination, loan);
                if (!is<Id<Slot>>(source)) {
                    return null;
                }
                const input = through(frame, source);
                const copied = explicit(frame, call, input, false);
                return deliver(frame, call, copied, this.visit.mode, new Observe());
            }
            const result = explicit(frame, call, place, transfer.moving);
            if (frame.targets.kind(stored).same(kindNever)) {
                return null;
            }
            const converted = widen(frame, row, stored, destination, result);
            return deliver(frame, call, converted, this.visit.mode, new Observe());
        }
        const mode = this.visit.mode;
        if (mode === null) {
            throw new Error("A named place needs an access");
        }
        const form = row.meaning;
        // A test can retain a loan of a constant even for an expression that gives a fresh value.
        if (
            is<Present>(form) &&
            form.temporary &&
            mode.owned() &&
            this.path.next === null &&
            frame.builder.rows.slots.at(root).content.owned()
        ) {
            return takePresent(frame, row, place, stored);
        }
        // The rows of a path behind a choice do not say what each arm holds.
        const input = viewed(frame, node, place, mode, this.path.next === null ? row.type : stored).slot;
        if (frame.targets.kind(stored).same(kindNever)) {
            return null;
        }
        return this.path.next === null ? widen(frame, row, stored, row.type, input) : input;
    }
}

export class Selection implements ImplicitlyCopyable {
    readonly project: Project;
    readonly suffix: Id<Segment> | null;
    readonly choice: Choice;

    constructor(project: Project, suffix: Id<Segment> | null, choice: Choice) {
        this.project = project;
        this.suffix = suffix;
        this.choice = choice;
    }
}

export class Computed implements ImplicitlyCopyable {
    readonly project: Project;

    constructor(project: Project) {
        this.project = project;
    }
}

export class ConvertInput implements ImplicitlyCopyable {
    readonly input: ExpressionId;
    readonly to: TypeId;

    readonly mode: PassingMode;

    constructor(input: ExpressionId, to: TypeId, mode: PassingMode) {
        this.mode = mode;
        this.input = input;
        this.to = to;
    }
}

// The input is a copy. The call gets a loan of it.
export class CopiedInput implements ImplicitlyCopyable {
    readonly input: ExpressionId;
    readonly to: TypeId;

    constructor(input: ExpressionId, to: TypeId) {
        this.input = input;
        this.to = to;
    }

    finish(frame: mut<Frame>, rows: TypedRows, value: Taken | null): Taken | null {
        const source = rows.expressions.at(this.input);
        const converted = widen(frame, source, source.type, this.to, value);
        if (converted === null || is<Id<Slot>>(converted) || !frame.targets.kind(source.type).same(kindAbsence)) {
            return deliver(frame, source.node, converted, readPassing, new ProofOnly());
        }
        return stored(frame, source.node, source.type, converted, readPassing);
    }
}

export class IndexInput implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly element: Element;
    // Null if nothing asks for the place of the array.
    private readonly pin: ArrayPin | null;

    constructor(id: ExpressionId, element: Element, pin: ArrayPin | null) {
        this.id = id;
        this.element = element;
        this.pin = pin;
    }

    begin(frame: mut<Frame>, rows: TypedRows, segments: Arena<Segment>, values: List<Taken | null>): Snapshot {
        const pin = this.pin;
        if (pin === null) {
            return new Snapshot(this.id, this.element, null, null);
        }
        const root = rowAt(values, rowCount(values) - 1);
        const place = pin.place(frame, rows, segments, root);
        const hold = place !== null && needsPin(rows, this.element.index) ? pin.hold(frame, place) : null;
        return new Snapshot(this.id, this.element, hold, place);
    }
}

export class PathPart implements ImplicitlyCopyable {
    readonly id: ExpressionId;

    constructor(id: ExpressionId) {
        this.id = id;
    }
}

// A segment follows the selected branch of a choice. Schedule outer indices last.
export function scheduleIndices(
    frame: mut<Frame>,
    rows: TypedRows,
    segments: mut<Arena<Segment>>,
    path: Segment,
    tasks: mut<List<Task>>,
): void {
    let leaves = new IdList<TypedExpression>();
    leaves.append(path.leaf);
    let next = path.next;
    while (next !== null) {
        const part = segments.at(next);
        leaves.append(part.leaf);
        next = part.next;
    }
    let outer = true;
    while (leaves.count() !== 0) {
        let current = leaves.pop();
        const root = rootOf(frame, rows, current);
        while (!current.same(root)) {
            const row = rows.expressions.at(current);
            const op = row.meaning;
            if (!outer) {
                frame.occurrences.expression(frame.builder, new Origin(row.node, roleWritten), row.type);
                appendRow<Task>(tasks, new PathPart(current));
            }
            outer = false;
            if (is<Projection>(op)) {
                current = op.base;
            } else if (is<View>(op)) {
                current = op.base;
            } else if (is<Element>(op)) {
                let pin: ArrayPin | null = null;
                const kind = frame.targets.kind(rows.expressions.at(op.base).type);
                if (needsPin(rows, op.index) || lengthVaries(kind)) {
                    const site = leaves.count() === 0 ? row.node : rows.expressions.at(leaves.at(0)).node;
                    pin = new ArrayPin(site, arrayPath(segments, leaves, op.base));
                }
                appendRow<Task>(tasks, new IndexInput(current, op, pin));
                current = op.base;
            } else {
                break;
            }
        }
    }
}

export class CloneInput implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly target: InstanceId | CopyTarget;

    constructor(visit: Visit, target: InstanceId | CopyTarget) {
        this.visit = visit;
        this.target = target;
    }
}

// Finish this input before the next argument. Verification sees the ordinary
// transfer into the private identity function and cleanup of its result.
export class JobInput implements ImplicitlyCopyable {
    readonly input: ExpressionId;
    readonly type: TypeId;
    readonly plain: InstanceId;

    constructor(input: ExpressionId, type: TypeId, plain: InstanceId) {
        this.input = input;
        this.type = type;
        this.plain = plain;
    }

    finish(frame: mut<Frame>, rows: TypedRows, value: Taken | null): Taken | null {
        const origin = new Origin(rows.expressions.at(this.input).node, roleWritten);
        frame.occurrences.wrap(frame.builder, origin, this.type);
        const result = value === null ? null : frame.temporary(this.type);
        const answer = unary(frame, origin, this.plain, result, value);
        const call = answer.expression(frame, 1, false);
        frame.occurrences.endExpression(frame.builder, move(call), ownedPassing, null);
        return result;
    }
}

export type Task =
    | CloneInput
    | JobInput
    | IndexInput
    | PathPart
    | Snapshot
    | ConvertInput
    | CopiedInput
    | Visit
    | Fill
    | Finish
    | Fallback
    | Arm
    | Project
    | Selection
    | Computed;
