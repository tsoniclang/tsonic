import { kindNever } from "../../types/domains/domains.js";
import { Leave, ProofOnly } from "../../core/bodies/structure.js";
import { SplitBindings, Split as SplitStatement } from "../../core/bodies/statements.js";
import type { Child } from "../../core/bodies/links.js";
import { Activate as ActivatePhase } from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    Building,
    Element,
    type ExpressionId,
    Projection,
    Read,
    ResourceCall,
    View,
} from "../../typing/rows/expressions.js";
import type { LocalId } from "../../typing/rows/locals.js";
import type { Splitting } from "../../typing/rows/statements.js";
import { destinationRoot, expression, granted } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { hold, needsPin, unpin } from "../places/pins.js";
import { projected } from "../places/places.js";
import { read } from "../places/transfers.js";
import { install, operand } from "../values/values.js";

// A source with its loan, and the position.
class Cut implements ImplicitlyCopyable {
    readonly source: SlotId;
    readonly at: Operand;

    constructor(source: SlotId, at: Operand) {
        this.source = source;
        this.at = at;
    }
}

function declare(frame: mut<Frame>, rows: TypedRows, local: LocalId | null): void {
    if (local !== null) {
        frame.declare(local, rows.locals.at(local));
    }
}

// The source and the position of one split, as they are written.
class Written implements ImplicitlyCopyable {
    private readonly source: ExpressionId;
    private readonly at: ExpressionId;
    private readonly mode: PassingMode;

    constructor(source: ExpressionId, at: ExpressionId, mode: PassingMode) {
        this.source = source;
        this.at = at;
        this.mode = mode;
    }

    // The place is held while the position is evaluated, and lent afterwards.
    private placed(frame: mut<Frame>, rows: TypedRows): Cut | null {
        const root = destinationRoot(frame, rows, this.source, this.mode);
        if (root === null) {
            return null;
        }
        if (!is<Id<Slot>>(root)) {
            throw new Error("Expected storage for a split");
        }
        const node = rows.expressions.at(this.source).node;
        const place = projected(frame, rows, this.source, root, false);
        const pin = needsPin(rows, this.at) ? hold(frame, node, place) : null;
        const position = expression(frame, rows, this.at);
        if (position === null) {
            return null;
        }
        unpin(frame, node, pin);
        const loan = read(frame, node, place, this.mode, new ProofOnly());
        return new Cut(loan, operand(frame, position));
    }

    evaluate(frame: mut<Frame>, rows: TypedRows): Cut | null {
        const form = rows.expressions.at(this.source).meaning;
        if (is<Read | Building | Element | Projection | View>(form)) {
            return this.placed(frame, rows);
        }
        const loan: Taken | null = granted(frame, rows, this.source, this.mode);
        if (loan === null) {
            return null;
        }
        if (!is<Id<Slot>>(loan)) {
            throw new Error("Expected the loan of a split");
        }
        const position = expression(frame, rows, this.at);
        return position === null ? null : new Cut(loan, operand(frame, position));
    }
}

function store(frame: mut<Frame>, origin: Origin, local: LocalId | null, half: SlotId): void {
    if (local === null) {
        return;
    }
    const slot = frame.slot(local);
    install(frame, origin, slot, half);
}

// Two loans of the halves, and the names that hold them.
export function split(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Splitting): void {
    declare(frame, rows, action.first);
    declare(frame, rows, action.second);
    const row = rows.expressions.at(action.call);
    const call = row.meaning;
    if (!is<ResourceCall>(call)) {
        throw new Error("Expected the call of a split");
    }
    const origin = new Origin(node, roleWritten);
    const mode = call.operation.inputs.at(0);
    const written = new Written(rows.argument(call.first, 0), rows.argument(call.first, 1), mode);
    frame.beginExpression();
    const cut = written.evaluate(frame, rows);
    if (frame.stopped()) {
        return;
    }
    if (cut === null) {
        frame.endExpression(origin);
        frame.occurrences.interrupted(frame.builder, origin, frame.targets.primitive(kindNever));
        return;
    }
    const scope = frame.scope();
    const first = frame.builder.loan(row.type, mode, scope, null);
    const second = frame.builder.loan(row.type, mode, scope, null);
    const begin = frame.builder.point(new ActivatePhase());
    frame.emitAt(new Origin(row.node, roleWritten), new Split(first, second, cut.source, cut.at, action.fails), begin);
    store(frame, origin, action.first, first);
    store(frame, origin, action.second, second);
    const left = frame.builder.binding(action.first === null ? first : frame.slot(action.first));
    const right = frame.builder.binding(action.second === null ? second : frame.slot(action.second));
    const source = frame.occurrences.child(begin);
    const at = frame.occurrences.child(begin);
    frame.endExpression(origin);
    const end = frame.builder.point(new Leave());
    frame.occurrences.endStatement(
        frame.builder,
        new SplitStatement<Child>(source, at, new SplitBindings(left, right, mode), begin, end),
    );
}
