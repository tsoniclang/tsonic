import { Id } from "../../base/identity/id.js";
import {
    type owned,
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import {
    mutablePassing,
    ownedPassing,
    type PassingMode,
    readPassing,
    type TypeId,
} from "../../types/rows/type-rows.js";
import { ArrayBuild, ClosureBuild, Complete, InterfaceBuild, Join, Widen } from "../operations/build.js";
import { Call, type Target } from "../operations/call.js";
import { Background, Leave, ReturnExit } from "../operations/control.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import type { Parts } from "../operations/parts.js";
import { Test as Presence } from "../operations/compute.js";
import { Borrow, Copy, Move, Pin, Write } from "../operations/transfer.js";
import type { ConstantId } from "../storage/constant.js";
import type { ModuleConstantId } from "../storage/key.js";
import { TargetStep, type Place, type PlaceId, selector, type Taken } from "../storage/place.js";
import { type Slot, type SlotId } from "../storage/slot.js";
import type { Body } from "./body.js";
import {
    type InputSink,
    partSlots,
    resultOf,
    returnedTo,
    type SlotInput,
    visitIndices,
    visitInputs,
} from "./inputs.js";
import { type ActionId, EndRemaining, Lose, RunEnd, type Work } from "./release.js";
import {
    Callee,
    type Facts,
    None,
    type Recipient,
    type Subject,
    Thread,
    type Use,
    type Verified,
    type UseAction,
    useChange,
    useEnd,
    useLend,
    usePut,
    useRead,
    useTake,
} from "./verified.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Convert } from "../operations/compute.js";
import { AccessProof, callHandoff, OperandSources, testHandoff } from "./operands.js";
import { Fillers } from "./fillers.js";
import { expressionInputs, statementInputs } from "./children.js";
import {
    type Field,
    type SharedField,
    type ArmValue,
    type ThroughLoan,
    Element,
    Projection,
    Read,
    Coalesce,
    Call as InvokeValue,
    Construct,
    Initializer,
    AppendRange,
    Interpolate,
    Wait,
    type ExpressionKind,
    Scalar,
} from "./expressions.js";
import type { Child, OpenQuotation, OpenScalar, Pause, Site, Structure } from "./links.js";
import {
    Acquire,
    Convert as ConvertPhase,
    Install,
    ExpressionRef,
    type Occurrence,
    Point,
    StatementRef,
    Test,
    sameNode,
    samePoint,
} from "./structure.js";
import { Value } from "./ways.js";
import { Destructure, Offer, PatternCheck, ReturnValue, Store, Update, type StatementKind } from "./statements.js";
import { bindOperands, InputUse } from "./consumers.js";

export { observedPresence } from "./operands.js";

// The operation fixes the access. Loan analysis supplies support and duration for this occurrence.
export class OperandUse implements ImplicitlyCopyable {
    readonly action: UseAction;
    readonly subject: Subject;
    readonly recipient: Recipient;
    readonly access: PassingMode;

    constructor(action: UseAction, subject: Subject, recipient: owned<Recipient>, access: PassingMode) {
        this.action = action;
        this.subject = subject;
        this.recipient = move(recipient);
        this.access = access;
    }
}

function receiver(op: Operation | null): Recipient {
    if (is<Write>(op)) {
        return op.place;
    }
    if (is<Call>(op)) {
        return new Callee();
    }
    if (is<Background>(op)) {
        return new Thread();
    }
    if (is<ArrayBuild>(op)) {
        return op.result;
    }
    if (is<ClosureBuild>(op)) {
        return op.result;
    }
    if (is<InterfaceBuild>(op)) {
        return op.result;
    }
    if (is<Widen>(op)) {
        return op.result;
    }
    return new None();
}

class Accesses implements InputSink {
    rows: mut<List<OperandUse>, rows>;
    private readonly body: borrow<Body, body>;
    private readonly op: Operation | null;

    constructor(body: Body, op: Operation | null, rows: mut<List<OperandUse>>) {
        this.rows = rows;
        this.body = body;
        this.op = op;
    }

    private operand(this: mut<Accesses>, id: Taken, take: boolean): void {
        if (!take) {
            appendRow(this.rows, new OperandUse(useRead, id, new None(), readPassing));
            return;
        }
        const access = is<Id<Slot>>(id) ? this.body.slot(id).content : ownedPassing;
        appendRow(this.rows, new OperandUse(useTake, id, receiver(this.op), access));
    }

    input(this: mut<Accesses>, value: SlotInput): void {
        // The root is already part of the subject of path().
        if (value.place !== null) {
            return;
        }
        if (is<Complete>(this.op)) {
            appendRow(this.rows, new OperandUse(useChange, value.slot, new None(), mutablePassing));
        } else {
            this.operand(value.slot, value.taken);
        }
    }

    constant(this: mut<Accesses>, id: ConstantId, take: boolean): void {
        this.operand(id, take);
    }
    global(this: mut<Accesses>, _id: ModuleConstantId): void {}

    path(this: mut<Accesses>, id: PlaceId): void {
        const op = this.op;
        if (is<Write>(op)) {
            return;
        }
        if (is<Borrow>(op)) {
            appendRow(this.rows, new OperandUse(useLend, id, op.result, op.access));
        } else if (is<Pin>(op)) {
            appendRow(this.rows, new OperandUse(useLend, id, op.result, readPassing));
        } else if (is<Move>(op)) {
            appendRow(this.rows, new OperandUse(useTake, id, op.result, this.body.slot(op.result).content));
        } else {
            appendRow(this.rows, new OperandUse(useRead, id, new None(), readPassing));
        }
    }

    private put(this: mut<Accesses>, slot: SlotId): void {
        appendRow(this.rows, new OperandUse(usePut, slot, new None(), this.body.slot(slot).content));
    }

    outputs(this: mut<Accesses>, row: OperationRow): void {
        const op = row.operation;
        if (is<Leave>(op)) {
            // Only the pending return acquires the slot. A displaced return still needs its Lose.
            const exit = op.exit;
            if (is<ReturnExit>(exit) && exit.value !== null) {
                this.operand(exit.value, true);
            }
        } else if (is<Write>(op)) {
            const root = this.body.place(op.place);
            const slot = root.root;
            const access = is<Id<Slot>>(slot) && root.steps.count === 0 ? this.body.slot(slot).content : ownedPassing;
            appendRow(this.rows, new OperandUse(usePut, op.place, new None(), access));
        } else if (is<Parts>(op)) {
            const parts = partSlots(this.body, op);
            for (let i: uint32 = 0; i < parts.count(); i += 1) {
                this.put(parts.at(i));
            }
        } else {
            const back = returnedTo(row.operation);
            if (back !== null) {
                this.put(back);
            }
            const result = resultOf(row.operation);
            if (result !== null) {
                this.put(result);
            }
        }
    }
}

export function orderedUses(body: Body, id: OperationId): List<OperandUse> {
    const row = body.row(id);
    let uses = createList<OperandUse>();
    let out = new Accesses(body, row.operation, uses);
    visitInputs(out, body.rows, row.operation);
    out.outputs(row);
    return move(uses);
}

// The generated paths used before installation have only field steps.
export function endUses(place: PlaceId): List<OperandUse> {
    let uses = createList<OperandUse>();
    appendRow(uses, new OperandUse(useEnd, place, new None(), ownedPassing));
    return move(uses);
}

export function endType(body: Body, facts: Facts, work: Work): TypeId | null {
    if (is<RunEnd>(work)) {
        return body.place(facts.releases.at(work.step).place).type;
    }
    if (is<EndRemaining>(work)) {
        return body.slot(facts.parts.at(work.parts).source).type;
    }
    if (!is<Lose>(work)) {
        return null;
    }
    const lost = work.result;
    return is<Value>(lost) && lost.mode.owned() ? lost.type : null;
}

// Write already names the Put performed by Install. Select reads only a presence flag.
export function orderedActionUses(body: Body, facts: Facts, id: ActionId): List<OperandUse> {
    const work = facts.actions.at(id).work;
    if (is<RunEnd>(work)) {
        const place = facts.releases.at(work.step).place;
        if (body.place(place).steps.count === 0) {
            return endUses(place);
        }
    }
    let uses = createList<OperandUse>();
    let out = new Accesses(body, null, uses);
    if (is<RunEnd>(work)) {
        const place = facts.releases.at(work.step).place;
        visitIndices(out, body.rows, place);
        appendRow(out.rows, new OperandUse(useEnd, place, new None(), ownedPassing));
    } else if (is<EndRemaining>(work)) {
        const slot = facts.parts.at(work.parts).source;
        appendRow(out.rows, new OperandUse(useEnd, slot, new None(), body.slot(slot).content));
    } else if (is<Lose>(work)) {
        const lost = work.result;
        if (is<Value>(lost)) {
            appendRow(out.rows, new OperandUse(useEnd, lost.slot, new None(), lost.mode));
        }
    }
    return move(uses);
}

// A prefix sum over phases in each reference family makes every checked
// lookup independent of source order and the positions of neighboring rows.
class PhaseUses {
    converted: boolean;
    unnamed: boolean;
    previous: boolean;
    operations: IdList<OperationRow>;
    children: List<Child>;

    constructor(acquire: boolean) {
        this.converted = false;
        this.unnamed = acquire;
        this.previous = false;
        this.operations = new IdList<OperationRow>();
        this.children = createList<Child>();
    }
}

// A proof operation can consume an ordered prefix in one step. Each child
// names its handoff, which can differ from the proof consumer at a call or join.
class OperandGroup implements ImplicitlyCopyable {
    readonly point: Point;
    readonly count: uint32;

    constructor(point: Point, count: uint32) {
        this.point = point;
        this.count = count;
    }
}

class PhaseIndex {
    private readonly serial: uint32;
    private readonly statements: Uint32Vector;
    private readonly expressions: Uint32Vector;
    phases: List<PhaseUses>;
    inputs: List<InputUse>;

    destinations: Uint32Vector;

    constructor(tree: Structure, places: uint32) {
        this.destinations = zeros(places);
        this.serial = tree.owner.serial;
        let statements = new Uint32Vector(0xffff_ffff);
        let expressions = new Uint32Vector(0xffff_ffff);
        let phases = createList<PhaseUses>();
        let inputs = createList<InputUse>();
        statements.append(0);
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const site: borrow<Site> = rowAt(tree.statements, i).site;
            for (let j: uint32 = 0; j < rowCount(site.phases); j += 1) {
                appendRow(phases, new PhaseUses(is<Acquire>(rowAt(site.phases, j))));
            }
            statements.append(rowCount(phases));
        }
        expressions.append(rowCount(phases));
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const site: borrow<Site> = rowAt(tree.expressions, i).site;
            appendRow(inputs, new InputUse(new ExpressionRef(tree.owner, i), site));
            for (let j: uint32 = 0; j < rowCount(site.phases); j += 1) {
                appendRow(phases, new PhaseUses(is<Acquire>(rowAt(site.phases, j))));
            }
            expressions.append(rowCount(phases));
        }
        this.statements = move(statements);
        this.expressions = move(expressions);
        this.phases = move(phases);
        this.inputs = move(inputs);
    }

    position(point: Point): uint32 | null {
        const node = point.node;
        if (is<StatementRef>(node)) {
            if (node.owner.serial !== this.serial || node.position >= this.statements.count() - 1) {
                return null;
            }
            const first = this.statements.at(node.position);
            return point.phase < this.statements.at(node.position + 1) - first ? first + point.phase : null;
        }
        if (node.owner.serial !== this.serial || node.position >= this.expressions.count() - 1) {
            return null;
        }
        const first = this.expressions.at(node.position);
        return point.phase < this.expressions.at(node.position + 1) - first ? first + point.phase : null;
    }

    at(point: Point): borrow<PhaseUses, this> {
        const id = this.position(point);
        if (id === null) {
            throw new Error("Invalid body point");
        }
        return rowAt(this.phases, id);
    }

    input(child: ExpressionRef): borrow<InputUse, this> {
        if (child.owner.serial !== this.serial || child.position >= rowCount(this.inputs)) {
            throw new Error("Invalid body operand");
        }
        return rowAt(this.inputs, child.position);
    }

    // Count the operand at its declared take even when the proof consumes
    // its value at a later invocation or suspension.
    private name(this: mut<PhaseIndex>, owner: Occurrence, point: Point): boolean {
        const position = this.position(point);
        if (position === null || !sameNode(owner, point.node)) {
            return false;
        }
        editRow(this.phases, position).unnamed = false;
        return true;
    }

    private attach(
        this: mut<PhaseIndex>,
        code: Verified,
        makers: Fillers,
        owner: Occurrence,
        list: List<Child>,
        group: OperandGroup | null,
    ): boolean {
        const tree = code.body.structure();
        for (let i: uint32 = 0; i < rowCount(list); i += 1) {
            const edge = rowAt(list, i);
            const id = edge.expression;
            if (id.owner.serial !== this.serial || id.position >= rowCount(this.inputs)) {
                return false;
            }
            const take = edge.take;
            if ((!sameNode(take.node, owner) && !sameNode(take.node, id)) || !this.name(take.node, take)) {
                return false;
            }
            const convert = edge.convert;
            if (convert !== null) {
                const at = this.position(convert);
                if (
                    at === null ||
                    !sameNode(convert.node, owner) ||
                    convert.phase >= take.phase ||
                    rowAt(this.phases, at).converted ||
                    this.at(convert).operations.count() !== 1
                ) {
                    return false;
                }
                const step = is<StatementRef>(owner)
                    ? rowAt(rowAt(tree.statements, owner.position).site.phases, convert.phase)
                    : rowAt(rowAt(tree.expressions, owner.position).site.phases, convert.phase);
                const op = code.body.row(this.at(convert).operations.at(0)).operation;
                if (!(is<Widen>(op) && is<ConvertPhase>(step)) && !(is<Write>(op) && is<Install>(step))) {
                    return false;
                }
                editRow(this.phases, at).converted = true;
            }
            const test = edge.decision;
            if (test !== null) {
                if (
                    !sameNode(test.node, id) ||
                    this.position(test) === null ||
                    !is<Test>(rowAt(rowAt(tree.expressions, id.position).site.phases, test.phase))
                ) {
                    return false;
                }
                if (is<StatementRef>(owner) && !testHandoff(code, makers, owner, edge, this.at(test).operations)) {
                    return false;
                }
            }
            const old = rowAt(this.inputs, id.position).parent;
            let consume = group !== null && i < group.count ? group.point : take;
            if (is<StatementRef>(owner)) {
                const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, owner.position).kind;
                if (is<Store<Child>>(kind) && kind.value.expression.position === id.position) {
                    consume = kind.install;
                } else if (is<ReturnValue<Child>>(kind) && kind.install !== null) {
                    // Other returns may install into this same result slot.
                    // Bind the operand at the write of this return alone.
                    consume = kind.install;
                    if (
                        !sameNode(consume.node, owner) ||
                        consume.phase >= take.phase ||
                        (convert !== null && convert.phase >= consume.phase)
                    ) {
                        return false;
                    }
                }
            }
            const phase = this.position(consume);
            if (phase === null || old !== null) {
                return false;
            }
            editRow(this.inputs, id.position).parent = owner;
            editRow(this.inputs, id.position).edge = edge;
            appendRow(editRow(this.phases, phase).children, edge);
        }
        return true;
    }

    // Each expression has exactly one incoming edge. Prove that the reverse
    // chain reaches a statement, including components outside the root.
    private rooted(): boolean {
        const count = rowCount(this.inputs);
        let marks = zeros(count);
        let stack = new Uint32Vector(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            let cursor = i;
            while (marks.at(cursor) !== 2) {
                const input = rowAt(this.inputs, cursor);
                const parent = input.parent;
                if (marks.at(cursor) === 1 || parent === null || this.position(input.observation) === null) {
                    return false;
                }
                marks.replace(cursor, 1);
                stack.append(cursor);
                if (is<StatementRef>(parent)) {
                    break;
                }
                cursor = parent.position;
            }
            while (stack.count() !== 0) {
                marks.replace(stack.pop(), 2);
            }
        }
        return true;
    }

    // A right operand can prevent the write. When an old value was
    // observed, its access still proves the private change loan.
    private destination(
        this: mut<PhaseIndex>,
        code: Verified,
        makers: Fillers,
        store: Store<Child> | Update<Child>,
        place: PlaceId,
        node: StatementRef,
    ): boolean {
        let install: Point;
        let selected: Point;
        let old: Point | null;
        if (is<Store<Child>>(store)) {
            const previous = store.previous;
            old = previous === null ? null : previous.old;
            if (old !== null && !this.name(is<ExpressionRef>(old.node) ? store.value.expression : node, old)) {
                return false;
            }
            install = store.install;
            selected = store.place.take;
        } else {
            old = store.old;
            if (!this.name(node, old)) {
                return false;
            }
            install = store.install;
            selected = store.place.take;
        }
        if (this.position(install) === null || place.position >= code.body.rows.places.count()) {
            return false;
        }
        let target: PlaceId | null = null;
        const writes = this.at(install).operations.count();
        if (writes !== 0) {
            if (writes !== 1) {
                return false;
            }
            const write = code.body.row(this.at(install).operations.at(0)).operation;
            if (!is<Write>(write)) {
                return false;
            }
            target = write.place;
        }
        if (old !== null) {
            if (this.position(old) === null || this.at(old).operations.count() !== 1) {
                return false;
            }
            const read = code.body.row(this.at(old).operations.at(0)).operation;
            const held = is<Copy>(read) ? read.place : is<Borrow>(read) ? read.place : null;
            if (held === null || (target !== null && !target.same(held))) {
                return false;
            }
            target = held;
        }
        if (target === null) {
            return true;
        }
        const path = code.body.place(target);
        const slot = path.root;
        const source = is<Id<Slot>>(slot) ? makers.source(slot) : null;
        const tree = code.body.structure();
        if (source !== null && sameNode(tree.link(source).point.node, install.node)) {
            const loan = code.body.row(source).operation;
            const acquire = tree.link(source).point;
            if (
                is<Borrow>(loan) &&
                loan.access.mutable() &&
                selected.phase < acquire.phase &&
                acquire.phase < install.phase &&
                path.steps.count === 1 &&
                is<TargetStep>(code.body.step(code.body.at(path.steps, 0)))
            ) {
                if (
                    !loan.place.same(place) ||
                    (old !== null && sameNode(old.node, acquire.node) && acquire.phase >= old.phase)
                ) {
                    return false;
                }
                this.destinations.replace(target.position, place.position + 1);
                return true;
            }
        }
        return old === null && target.same(place);
    }

    private access(
        this: mut<PhaseIndex>,
        code: Verified,
        node: ExpressionRef,
        site: Site,
        at: Point | null,
        after: Point | null,
    ): boolean {
        let proof = new AccessProof(at);
        for (let i: uint32 = after === null ? 0 : after.phase + 1; i < rowCount(site.phases); i += 1) {
            const point = new Point(node, i);
            if (!proof.accept(code, point, this.at(point).operations, rowAt(site.phases, i))) {
                return false;
            }
        }
        return proof.complete() && (at === null || this.name(node, at));
    }

    private indexOperations(this: mut<PhaseIndex>, code: Verified): boolean {
        const tree = code.body.structure();
        if (rowCount(tree.links) !== code.body.operationCount()) {
            return false;
        }
        // A compound computation can own the observation of its first
        // operand. This load gives the old operand a place, not the result.
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
            if (is<Store<Child>>(kind) && kind.previous !== null) {
                const at = this.position(kind.previous.old);
                if (at === null) {
                    return false;
                }
                editRow(this.phases, at).previous = true;
            }
        }
        for (let i: uint32 = 0; i < rowCount(tree.links); i += 1) {
            const link = rowAt(tree.links, i);
            const phase = this.position(link.point);
            if (phase === null || link.position !== rowAt(this.phases, phase).operations.count()) {
                return false;
            }
            const op = new Id<OperationRow>(i);
            editRow(this.phases, phase).operations.append(op);
            const node = link.point.node;
            const work = code.body.row(op).operation;
            if (is<ExpressionRef>(node) && code.reached(op) && !rowAt(this.phases, phase).previous) {
                const expression = rowAt(tree.expressions, node.position);
                const meaning: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> =
                    expression.kind;
                // The length probe borrows the collection before its bounds
                // check. Only the subsequent access names the selected element.
                if (is<Projection<Child>>(meaning)) {
                    const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = meaning.part;
                    if (is<Element<Child>>(part) && link.point.phase <= part.bounds.phase) {
                        continue;
                    }
                }
                // Preparing an argument in the caller does not give the call
                // result the address of its input.
                if (is<InvokeValue<Child, Target>>(meaning) && link.point.phase < meaning.invoke.phase) {
                    continue;
                }
                if (is<Copy>(work)) {
                    editRow(this.inputs, node.position).location(work.place);
                } else if (is<Move>(work)) {
                    editRow(this.inputs, node.position).location(work.place);
                } else if (is<Borrow>(work)) {
                    editRow(this.inputs, node.position).location(work.place);
                } else if (is<Pin>(work)) {
                    editRow(this.inputs, node.position).location(work.place);
                }
            }
        }
        return true;
    }

    private attachStatements(this: mut<PhaseIndex>, code: Verified, makers: Fillers): boolean {
        const tree = code.body.structure();
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const statement = rowAt(tree.statements, i);
            const children = statementInputs(statement);
            const node = new StatementRef(tree.owner, i);
            if (!this.attach(code, makers, node, children, null)) {
                return false;
            }
            const kind: borrow<StatementKind<Child, Pause, Point>> = statement.kind;
            if (is<Destructure<Child>>(kind)) {
                for (let j: uint32 = 0; j < rowCount(kind.parts); j += 1) {
                    if (!this.name(node, rowAt(kind.parts, j).acquire)) {
                        return false;
                    }
                }
            } else if (is<PatternCheck<Child>>(kind)) {
                const delivery = kind.delivery;
                if (delivery !== null && !this.name(node, delivery.acquire)) {
                    return false;
                }
            } else if (is<Offer<Child, Pause>>(kind) && !this.name(node, kind.transfer)) {
                return false;
            }
            const place = statement.destination;
            if (is<Store<Child>>(kind)) {
                if (place === null || !this.destination(code, makers, kind, place, node)) {
                    return false;
                }
                const condition = kind.condition;
                if (condition !== null) {
                    if (this.position(condition.old) === null || this.at(condition.old).operations.count() !== 1) {
                        return false;
                    }
                    const read = code.body.row(this.at(condition.old).operations.at(0)).operation;
                    const checked =
                        is<Presence>(read) && condition.presence
                            ? read.place
                            : is<Copy>(read) && !condition.presence
                              ? read.place
                              : null;
                    if (checked === null || !place.same(checked)) {
                        return false;
                    }
                }
                editRow(this.inputs, kind.place.expression.position).location(place);
            } else if (is<Update<Child>>(kind)) {
                if (place === null || !this.destination(code, makers, kind, place, node)) {
                    return false;
                }
                editRow(this.inputs, kind.place.expression.position).location(place);
            } else if (place !== null) {
                return false;
            }
        }
        return true;
    }

    private aggregate(
        this: mut<PhaseIndex>,
        code: Verified,
        makers: Fillers,
        node: ExpressionRef,
        children: List<Child>,
    ): boolean {
        const tree = code.body.structure();
        const row = rowAt(tree.expressions, node.position);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
        let group: OperandGroup | null = null;
        const end = this.expressions.at(node.position + 1);
        for (let i = this.expressions.at(node.position); i < end; i += 1) {
            const phase = rowAt(this.phases, i);
            for (let j: uint32 = 0; j < phase.operations.count(); j += 1) {
                const id = phase.operations.at(j);
                const op = code.body.row(id).operation;
                if (!code.reached(id) || !is<Join | ArrayBuild>(op)) {
                    continue;
                }
                if (group !== null) {
                    return false;
                }
                let count = rowCount(children);
                if (is<Join>(op)) {
                    if (!is<Interpolate<Child>>(kind) || op.parts.count !== count) {
                        return false;
                    }
                } else {
                    if (!is<Construct<Child>>(kind)) {
                        return false;
                    }
                    const receiver = kind.receiver;
                    if (
                        receiver.owner.serial !== this.serial ||
                        receiver.position >= rowCount(tree.bindings) ||
                        !rowAt(tree.bindings, receiver.position).slot.same(op.result)
                    ) {
                        return false;
                    }
                    count = 0;
                    while (count < rowCount(kind.parts)) {
                        const part = rowAt(kind.parts, count);
                        if (is<AppendRange<Child>>(part)) {
                            break;
                        }
                        if (
                            !is<Initializer<Child>>(part) ||
                            part.position !== count ||
                            !samePoint(part.install, tree.link(id).point) ||
                            !samePoint(part.value.take, part.install)
                        ) {
                            return false;
                        }
                        count += 1;
                    }
                    if (op.elements.count !== count) {
                        return false;
                    }
                }
                group = new OperandGroup(tree.link(id).point, count);
            }
        }
        return this.attach(code, makers, node, children, group);
    }

    link(this: mut<PhaseIndex>, code: Verified, makers: Fillers): boolean {
        if (!this.indexOperations(code) || !this.attachStatements(code, makers)) {
            return false;
        }
        const tree = code.body.structure();
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const row = rowAt(tree.expressions, i);
            const node = new ExpressionRef(tree.owner, i);
            const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
            if (is<Coalesce<Child>>(kind)) {
                const acquire = kind.acquire;
                if (acquire !== null && !this.name(node, acquire)) {
                    return false;
                }
            }
            if (is<Read>(kind) && !this.access(code, node, row.site, kind.acquire, null)) {
                return false;
            }
            if (is<Projection<Child>>(kind)) {
                const bounds = is<Element<Child>>(kind.part) ? kind.part.bounds : null;
                if (!this.access(code, node, row.site, kind.acquire, bounds)) {
                    return false;
                }
            }
            const children = expressionInputs(row);
            if (is<Interpolate<Child> | Construct<Child>>(kind)) {
                if (!this.aggregate(code, makers, node, children)) {
                    return false;
                }
                continue;
            }
            if (is<InvokeValue<Child, Target>>(kind) && !callHandoff(node, row.site, kind, children)) {
                return false;
            }
            let invoke: Point | null = is<InvokeValue<Child, Target>>(kind) ? kind.invoke : null;
            if (
                is<Scalar<Child>>(kind) &&
                kind.right !== null &&
                kind.left.take.phase === kind.right.take.phase &&
                kind.compute.phase !== kind.left.take.phase
            ) {
                invoke = kind.compute;
            }
            if (is<Wait<Child, Pause>>(kind)) {
                const suspend = kind.waiting.suspend;
                if (
                    !sameNode(suspend.node, node) ||
                    !sameNode(kind.task.take.node, node) ||
                    kind.task.take.phase >= suspend.phase
                ) {
                    return false;
                }
                invoke = suspend;
            }
            const group = invoke === null ? null : new OperandGroup(invoke, rowCount(children));
            if (!this.attach(code, makers, node, children, group)) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.phases); i += 1) {
            if (rowAt(this.phases, i).unnamed) {
                return false;
            }
        }
        return this.rooted();
    }
}

// The slots that one use needs. Those that hold the used storage or a loan of it come first. The selectors, such as the
// index of an element, and what supplies them come after these. A change through the use leaves them as they are.
class Supporting {
    readonly slots: IdList<Slot>;
    readonly addressed: uint32;

    constructor(slots: owned<IdList<Slot>>, addressed: uint32) {
        this.slots = move(slots);
        this.addressed = addressed;
    }
}

// At a use, an address retains its root and the slots that supply its
// selectors. Follow certified parent grants only while the loan needs them.
class Dependencies {
    private seen: Uint32Vector;
    private epoch: uint32;
    private pending: IdList<Slot>;
    private selectors: IdList<Slot>;

    constructor(size: uint32) {
        this.seen = zeros(size);
        this.epoch = 0;
        this.pending = new IdList<Slot>();
        this.selectors = new IdList<Slot>();
    }

    private slot(this: mut<Dependencies>, id: SlotId): void {
        if (this.seen.at(id.position) !== this.epoch) {
            this.seen.replace(id.position, this.epoch);
            this.pending.append(id);
        }
    }

    private place(this: mut<Dependencies>, body: Body, id: PlaceId): void {
        const place = body.place(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            this.slot(root);
        }
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const index = selector(body.step(body.at(place.steps, i)));
            if (index !== null) {
                this.selectors.append(index);
            }
        }
    }

    private subject(this: mut<Dependencies>, body: Body, value: Subject): void {
        if (is<Id<Slot>>(value)) {
            this.slot(value);
        } else if (is<Id<Place>>(value)) {
            this.place(body, value);
        }
    }

    private source(this: mut<Dependencies>, body: Body, id: OperationId): void {
        const op = body.row(id).operation;
        if (is<Copy>(op)) {
            this.place(body, op.place);
        } else if (is<Move>(op)) {
            this.place(body, op.place);
        } else if (is<Borrow>(op)) {
            this.place(body, op.place);
        } else if (is<Pin>(op)) {
            this.place(body, op.place);
        } else if (is<Write>(op)) {
            this.subject(body, op.value);
        } else if (is<Convert>(op)) {
            this.subject(body, op.operand);
        } else if (is<Widen>(op)) {
            this.subject(body, op.value);
        } else if (is<InterfaceBuild>(op)) {
            this.slot(op.value);
        }
    }

    private drain(this: mut<Dependencies>, code: Verified, makers: Fillers, result: mut<IdList<Slot>>): void {
        while (this.pending.count() !== 0) {
            const slot = this.pending.pop();
            result.append(slot);
            const source = makers.source(slot);
            if (source !== null && code.reached(source)) {
                this.source(code.body, source);
            }
        }
    }

    collect(this: mut<Dependencies>, code: Verified, makers: Fillers, use: Use): Supporting {
        this.epoch += 1;
        this.subject(code.body, use.subject);
        for (let i: uint32 = 0; i < use.support.count; i += 1) {
            let current = code.at(use.support, i);
            for (let n: uint32 = 0; n < code.supportCount(); n += 1) {
                const right = code.support(current);
                this.place(code.body, right.at);
                this.place(code.body, right.backing);
                for (let j: uint32 = 0; j < right.through.count; j += 1) {
                    const index = selector(code.body.step(code.at(right.through, j)));
                    if (index !== null) {
                        this.selectors.append(index);
                    }
                }
                const parent = right.parent;
                if (!right.needsParent || parent === null) {
                    break;
                }
                current = parent;
            }
        }
        let result = new IdList<Slot>();
        this.drain(code, makers, result);
        const addressed = result.count();
        // What a selector reads can have selectors of its own.
        while (this.selectors.count() !== 0) {
            const index = this.selectors.pop();
            this.slot(index);
            this.drain(code, makers, result);
        }
        return new Supporting(move(result), addressed);
    }
}

export class PointUses {
    readonly valid: boolean;
    private readonly table: PhaseIndex;
    private readonly dependencies: List<Supporting>;

    constructor(code: Verified, makers: Fillers) {
        let table = new PhaseIndex(code.body.structure(), code.body.placeCount());
        let valid = table.link(code, makers);
        if (valid) {
            const sources = new OperandSources(code, makers);
            for (let i: uint32 = 0; i < rowCount(table.phases); i += 1) {
                const phase = rowAt(table.phases, i);
                if (!bindOperands(code, sources, phase.children, phase.operations, table.inputs)) {
                    valid = false;
                    break;
                }
            }
        }
        let rows = createList<Supporting>();
        if (valid) {
            let dependencies = new Dependencies(code.body.slotCount());
            for (let i: uint32 = 0; i < code.useCount(); i += 1) {
                const use = code.use(new Id<Use>(i));
                appendRow(rows, dependencies.collect(code, makers, use));
            }
        }
        this.valid = valid;
        this.table = move(table);
        this.dependencies = move(rows);
    }

    parent(child: ExpressionRef): Occurrence {
        const parent = this.table.input(child).parent;
        if (parent === null) {
            throw new Error("Missing body operand owner");
        }
        return parent;
    }

    edge(child: ExpressionRef): Child {
        const edge = this.table.input(child).edge;
        if (edge === null) {
            throw new Error("Missing body operand edge");
        }
        return edge;
    }

    count(point: Point): uint32 {
        return this.table.at(point).operations.count();
    }

    operation(point: Point, position: uint32): OperationId {
        return this.table.at(point).operations.at(position);
    }

    takes(child: ExpressionRef): borrow<IdList<Use>, this> {
        return this.table.input(child).uses;
    }

    observed(child: ExpressionRef): Point {
        return this.table.input(child).observation;
    }

    place(child: ExpressionRef): PlaceId | null {
        return this.table.input(child).place;
    }

    destination(place: PlaceId): PlaceId {
        const selected = this.table.destinations.at(place.position);
        return selected === 0 ? place : new Id<Place>(selected - 1);
    }

    supporting(use: Id<Use>): borrow<IdList<Slot>, this> {
        return rowAt(this.dependencies, use.position).slots;
    }

    // How many of the supporting slots, from the first, hold the used storage or a loan of it. The others only select.
    addressed(use: Id<Use>): uint32 {
        return rowAt(this.dependencies, use.position).addressed;
    }
}
