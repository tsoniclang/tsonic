import { Id } from "../../../src/base/identity/id.js";
import { expressionInputs, statementInputs } from "../../../src/core/bodies/children.js";
import { Call, Element, Projection, Read, Start } from "../../../src/core/bodies/expressions.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import type { Child } from "../../../src/core/bodies/links.js";
import {
    Acquire,
    ExpressionRef,
    Handoff,
    type Occurrence,
    Point,
    SelectPlace,
    StatementRef,
} from "../../../src/core/bodies/structure.js";
import type { Action } from "../../../src/core/bodies/release.js";
import { PointUses } from "../../../src/core/bodies/uses.js";
import { useChange, useLend, usePut, useRead, useTake, type Verified } from "../../../src/core/bodies/verified.js";
import type { Target } from "../../../src/core/operations/call.js";
import { Background } from "../../../src/core/operations/control.js";
import type { OperationId, OperationRow } from "../../../src/core/operations/operation.js";
import { Borrow, Copy, Move } from "../../../src/core/operations/transfer.js";
import { ArmStep, FieldStep } from "../../../src/core/storage/place.js";
import { Cleanup } from "../../../src/core/storage/layout.js";
import { roleImplicitCopy } from "../../../src/core/storage/origin.js";
import { CaptureSlot, isTemporary, Slot } from "../../../src/core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import { Actions, ActionScope, type Retained } from "../../../src/program/targets/control/exits.js";
import { Homes, PublishedProof } from "../../../src/program/targets/control/homes.js";
import { Transfers } from "../../../src/program/targets/selection/transfers.js";
import { kindBoolean, kindChar, kindUnion } from "../../../src/types/domains/domains.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Device, type SelectedBody } from "../../../src/program/targets/control/bodies.js";
import type { Event } from "../../../src/program/targets/control/events.js";
import type { Facts } from "../../../src/program/targets/selection/facts.js";

// Recover the actual read from the verified operations, independently of
// the published Use. For implicit copies check the transfer decision's
// preconditions here before comparing it to the published access.
class Load {
    readonly expression: uint32;
    readonly statement: boolean;
    readonly parent: uint32;
    readonly access: string;

    constructor(child: Child, parent: Occurrence, access: string) {
        this.expression = child.expression.position;
        if (is<StatementRef>(parent)) {
            this.statement = true;
            this.parent = parent.position;
        } else {
            this.statement = false;
            this.parent = parent.position;
        }
        this.access = access;
    }
}

class Launch {
    readonly expression: uint32;
    readonly task: uint32;
    readonly background: boolean;

    constructor(expression: uint32, task: uint32, background: boolean) {
        this.expression = expression;
        this.task = task;
        this.background = background;
    }
}

function copied(program: Program, code: Verified, transfers: Transfers, id: OperationId, op: Copy): string {
    const lends = transfers.lends(id);
    const moves = transfers.moves(id);
    if (!moves && !lends) {
        return "CopyValue";
    }
    const place = code.body.place(op.place);
    const type = place.type;
    const kind = program.types.kind(type);
    if (
        !code.body.row(id).origin.role.same(roleImplicitCopy) ||
        !program.implicit(type) ||
        kind.numeric() ||
        kind.same(kindChar) ||
        kind.same(kindBoolean) ||
        (moves && lends)
    ) {
        throw new Error("Invalid transfer of an explicit or scalar copy");
    }
    if (lends) {
        if (!isTemporary(code.body.slot(op.result))) {
            throw new Error("Borrowed copy has an independent destination");
        }
        return "Lend";
    }
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        throw new Error("Moved from a constant");
    }
    const slot = code.body.slot(root);
    if (!slot.content.owned() || is<CaptureSlot>(slot.role) || is<Cleanup>(program.cleanup(slot.type))) {
        throw new Error("Moved out of retained storage");
    }
    let owner = slot.type;
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const part = code.body.step(code.body.at(place.steps, i));
        if (program.rows.shared(owner)) {
            throw new Error("Moved through a shared object");
        }
        if (is<FieldStep>(part)) {
            owner = part.type;
        } else if (is<ArmStep>(part) && i + 1 === place.steps.count) {
            if (!program.types.kind(owner).same(kindUnion) || !part.type.same(place.type)) {
                throw new Error("Moved through an arm with the wrong owner or result");
            }
            // A narrowed subunion is not one of the original alternatives.
            let matches: uint32 = 0;
            for (let j: uint32 = 0; j < program.types.alternativeCount(owner); j += 1) {
                if (program.types.alternative(owner, j).same(place.type)) {
                    matches += 1;
                }
            }
            if (matches !== 1) {
                throw new Error("Moved through an arm absent from its union");
            }
        } else {
            throw new Error("Moved from a dependent path");
        }
    }
    return "MoveValue";
}

function sourceAccess(program: Program, code: Verified, proof: InputProof, child: Child): string {
    const points: borrow<PointUses> = proof.points;
    const ref = child.expression;
    const row = rowAt(code.body.structure().expressions, ref.position);
    const at = points.observed(ref);
    // Measuring an array borrows the collection before selecting its element.
    let first: uint32 = 0;
    if (is<Projection<Child>>(row.kind) && is<Element<Child>>(row.kind.part)) {
        first = row.kind.part.bounds.phase + 1;
    }
    // A subsequent loan of this result does not change how the source was obtained.
    for (let i: uint32 = first; i <= at.phase; i += 1) {
        if (i !== at.phase && !is<Acquire>(rowAt(row.site.phases, i))) {
            continue;
        }
        const point = new Point(ref, i);
        for (let j: uint32 = 0; j < points.count(point); j += 1) {
            const id = points.operation(point, j);
            const op = code.body.row(id).operation;
            if (is<Copy>(op)) {
                return copied(program, code, proof.transfers, id, op);
            } else if (is<Move>(op)) {
                return "MoveValue";
            } else if (is<Borrow>(op)) {
                return "Lend";
            }
        }
    }
    const uses = points.takes(ref);
    if (uses.count() === 0) {
        if (!child.mode.owned()) {
            return "Lend";
        }
        if (program.implicit(row.type)) {
            return "CopyValue";
        }
        throw new Error("No proof of an owned read");
    }
    const use = code.use(uses.at(0));
    const source = use.subject;
    if (is<Id<Slot>>(source)) {
        const id = proof.makers.source(source);
        if (id !== null) {
            const op = code.body.row(id).operation;
            if (is<Copy>(op)) {
                return isTemporary(code.body.slot(source))
                    ? copied(program, code, proof.transfers, id, op)
                    : "CopyValue";
            }
        }
    }
    if (use.action.same(usePut) || use.action.same(useChange)) {
        return "SelectOnly";
    }
    if (use.action.same(useLend) || (is<Id<Slot>>(source) && !code.body.slot(source).content.owned())) {
        return "Lend";
    }
    if (use.action.same(useRead)) {
        return program.implicit(row.type) ? "CopyValue" : "Lend";
    }
    if (use.action.same(useTake)) {
        return use.access.owned() ? "MoveValue" : "Lend";
    }
    throw new Error("Unexpected operand of a verified read");
}

class InputProof {
    readonly points: PointUses;
    readonly makers: origins<Fillers, code>;
    readonly transfers: origins<Transfers, code>;

    constructor(program: Program, code: Verified, facts: Facts, number: uint32) {
        const makers = new Fillers(code.body);
        const points = new PointUses(code, makers);
        if (!points.valid) {
            throw new Error("Invalid proof operand index");
        }
        let kept = createList<Retained>();
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            appendRow<Retained>(kept, new Id<Action>(i));
        }
        const actions = new Actions(program, code, kept, new ActionScope(facts, number, null));
        const homes = new Homes(program, facts, new PublishedProof(number, code, actions), points, makers);
        this.transfers = new Transfers(program, code, homes.outline, points, homes.delayed);
        this.points = move(points);
        this.makers = move(makers);
    }

    collect(program: Program, code: Verified, children: List<Child>, loads: mut<List<Load>>): void {
        const points: borrow<PointUses> = this.points;
        const tree = code.body.structure();
        for (let i: uint32 = 0; i < rowCount(children); i += 1) {
            const child = rowAt(children, i);
            const input = rowAt(tree.expressions, child.expression.position);
            if (is<Read>(input.kind) || is<Projection<Child>>(input.kind)) {
                // The phase of a take can belong to a nested expression even
                // when the operand appears directly in a statement.
                const node = child.take.node;
                const select = is<StatementRef>(node)
                    ? is<SelectPlace>(rowAt(rowAt(tree.statements, node.position).site.phases, child.take.phase))
                    : is<SelectPlace>(rowAt(rowAt(tree.expressions, node.position).site.phases, child.take.phase));
                const access = select ? "SelectOnly" : sourceAccess(program, code, this, child);
                appendRow(loads, new Load(child, points.parent(child.expression), access));
            }
        }
    }
}

class DeviceText {
    readonly expression: uint32;
    readonly constant: uint32;

    constructor(expression: uint32, constant: uint32) {
        this.expression = expression;
        this.constant = constant;
    }
}

// A device instruction can require literal text even when its last
// argument names a module constant. Identify the permitted substitution
// from the verified instruction. Its published use still needs checking.
function texts(program: Program, code: Verified, facts: Facts, body: SelectedBody): List<DeviceText> {
    let result = createList<DeviceText>();
    if (is<Device>(body.domain)) {
        const device = rowAt(program.kernels.devices, facts.kernels.devices.at(body.number).position);
        const tree = code.body.structure();
        for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
            const id = new Id<OperationRow>(i);
            const literal = device.checks.literal(id);
            if (literal === null) {
                continue;
            }
            const ref = tree.link(id).point.node;
            if (!is<ExpressionRef>(ref)) {
                throw new Error("Device text without a call");
            }
            const row = rowAt(tree.expressions, ref.position);
            if (!is<Call<Child, Target>>(row.kind) || rowCount(row.kind.inputs) === 0) {
                throw new Error("Device text without a final argument");
            }
            const last = rowAt(row.kind.inputs, rowCount(row.kind.inputs) - 1);
            appendRow(result, new DeviceText(last.expression.position, literal.position));
        }
    }
    return move(result);
}

// Check the exact proof point independently of the selected owner.
// More than one operation can witness entry to a single phase.
function checkPhases(code: Verified, points: PointUses, original: Occurrence, events: List<Event>): void {
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const point = new Point(original, i);
        const count = points.count(point);
        if (count === 0) {
            continue;
        }
        let reached = false;
        for (let j: uint32 = 0; j < count; j += 1) {
            if (code.reached(points.operation(point, j))) {
                reached = true;
            }
        }
        if (rowAt(events, i).reachable !== reached) {
            throw new Error("Phase entry disagrees with its verified operations");
        }
    }
}

export class AccessProof {
    readonly statements: List<StatementRef>;
    readonly expressions: List<ExpressionRef>;
    readonly loads: List<Load>;
    readonly starts: List<Launch>;
    readonly literals: List<DeviceText>;

    constructor(program: Program, code: Verified, facts: Facts, body: SelectedBody, source: uint32) {
        const owner = body.owner;
        const tree = code.body.structure();
        const inputs = new InputProof(program, code, facts, source);
        const points: borrow<PointUses> = inputs.points;
        let statements = createList<StatementRef>();
        let expressions = createList<ExpressionRef>();
        let loads = createList<Load>();
        let starts = createList<Launch>();
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const row = rowAt(tree.statements, i);
            const id = new StatementRef(owner, i);
            appendRow(statements, id);
            checkPhases(code, points, new StatementRef(tree.owner, i), body.statement(id).events);
            inputs.collect(program, code, statementInputs(row), loads);
        }
        let matched: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const row = rowAt(tree.expressions, i);
            const ref = new ExpressionRef(owner, i);
            appendRow(expressions, ref);
            checkPhases(code, points, new ExpressionRef(tree.owner, i), body.expression(ref).events);
            inputs.collect(program, code, expressionInputs(row), loads);
            if (is<Start<Child>>(row.kind)) {
                const at = row.kind.task.take;
                if (
                    !is<ExpressionRef>(at.node) ||
                    at.node.position !== i ||
                    !is<Handoff>(rowAt(row.site.phases, at.phase))
                ) {
                    throw new Error("Start outside its own handoff");
                }
                let background = false;
                for (let j: uint32 = 0; j < points.count(at); j += 1) {
                    if (is<Background>(code.body.row(points.operation(at, j)).operation)) {
                        background = true;
                    }
                }
                if (background) {
                    matched += 1;
                }
                if (row.kind.background !== background) {
                    throw new Error("Start disagrees with verified background transfer");
                }
                appendRow(starts, new Launch(i, row.kind.task.expression.position, background));
            }
        }
        // Count in the other direction too. Dropping the whole Start wrapper
        // must fail even when the task itself still appears in the tree.
        let total: uint32 = 0;
        for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
            if (is<Background>(code.body.row(new Id<OperationRow>(i)).operation)) {
                total += 1;
            }
        }
        if (total !== matched) {
            throw new Error("Unmatched verified background transfer");
        }
        this.statements = move(statements);
        this.expressions = move(expressions);
        this.loads = move(loads);
        this.starts = move(starts);
        this.literals = texts(program, code, facts, body);
    }
}
