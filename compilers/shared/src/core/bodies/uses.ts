import { Id } from "../../base/identity/id.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import {
    mutablePassing,
    ownedPassing,
    type PassingMode,
    readPassing,
    type TypeId,
} from "../../types/rows/type-rows.js";
import { ArrayBuild, ClosureBuild, Complete, InterfaceBuild, Widen } from "../operations/build.js";
import { ListAction, MachineTarget, listAppend, listAppendOwned, listPush } from "../operations/machine.js";
import { Call, type Target, ValueTarget } from "../operations/call.js";
import { Background, Leave, ReturnExit } from "../operations/control.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import type { Parts } from "../operations/parts.js";
import { Borrow, Copy, Move, Pin, Write } from "../operations/transfer.js";
import type { ConstantId } from "../storage/constant.js";
import type { ModuleConstantId } from "../storage/key.js";
import { ElementStep, type Place, type PlaceId, selector, type Taken } from "../storage/place.js";
import { isTemporary, type Slot, type SlotId } from "../storage/slot.js";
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
import { Arithmetic, Bound, Convert } from "../operations/compute.js";
import type { Constant } from "../storage/constant.js";
import { filled, Fillers, wholeSlot } from "./fillers.js";
import { expressionInputs, statementInputs } from "./children.js";
import {
    AppendRange,
    Call as InvokeValue,
    Coalesce,
    Conditional,
    Construct,
    ShortCircuit,
    type ExpressionKind,
    Initializer,
    Literal,
    Read,
} from "./expressions.js";
import type { Child, OpenQuotation, OpenScalar, Pause, Site, Structure } from "./links.js";
import {
    Acquire,
    BindingRef,
    Convert as ConvertPhase,
    Handoff,
    Install,
    ExpressionRef,
    Observe,
    type Occurrence,
    type Phase,
    Point,
    SelectPlace,
    StatementRef,
    Test,
} from "./structure.js";
import { Value } from "./ways.js";
import { PatternCheck, Store, Update, type StatementKind } from "./statements.js";

// The operation fixes the access. Loan analysis supplies support and duration for this occurrence.
export class OperandUse implements ImplicitlyCopyable {
    readonly action: UseAction;
    readonly subject: Subject;
    readonly recipient: Recipient;
    readonly access: PassingMode;

    constructor(action: UseAction, subject: Subject, recipient: Recipient, access: PassingMode) {
        this.action = action;
        this.subject = subject;
        this.recipient = recipient;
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

    outputs(this: mut<Accesses>, op: Operation): void {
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
            const back = returnedTo(op);
            if (back !== null) {
                this.put(back);
            }
            const result = resultOf(op);
            if (result !== null) {
                this.put(result);
            }
        }
    }
}

export function orderedUses(body: Body, id: OperationId): List<OperandUse> {
    const op = body.row(id).operation;
    let uses = createList<OperandUse>();
    let out = new Accesses(body, op, uses);
    visitInputs(out, body.rows, op);
    out.outputs(op);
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
        return facts.releases.at(work.step).type;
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
    operations: IdList<OperationRow>;
    children: List<Child>;

    constructor() {
        this.operations = new IdList<OperationRow>();
        this.children = createList<Child>();
    }
}

class InputUse {
    parent: Occurrence | null;
    readonly observation: Point;
    uses: IdList<Use>;
    place: PlaceId | null;
    joined: boolean;

    constructor(node: ExpressionRef, site: Site) {
        this.parent = null;
        this.uses = new IdList<Use>();
        this.place = null;
        this.joined = false;
        let chosen: uint32 = 0;
        for (let j: uint32 = 0; j < rowCount(site.phases); j += 1) {
            const phase = rowAt(site.phases, j);
            if (is<Observe>(phase)) {
                chosen = j;
                break;
            }
            if (is<SelectPlace>(phase)) {
                chosen = j;
            }
        }
        this.observation = new Point(node, chosen);
    }

    location(this: mut<InputUse>, place: PlaceId): void {
        if (this.joined) {
            return;
        }
        if (this.place !== null && !this.place.same(place)) {
            this.joined = true;
            this.place = null;
        } else {
            this.place = place;
        }
    }
}

function sameNode(left: Occurrence, right: Occurrence): boolean {
    if (is<StatementRef>(left)) {
        return is<StatementRef>(right) && left.owner.serial === right.owner.serial && left.position === right.position;
    }
    return is<ExpressionRef>(right) && left.owner.serial === right.owner.serial && left.position === right.position;
}

class PhaseIndex {
    private readonly serial: uint32;
    private readonly statements: Uint32Vector;
    private readonly expressions: Uint32Vector;
    phases: List<PhaseUses>;
    inputs: List<InputUse>;

    constructor(tree: Structure) {
        this.serial = tree.owner.serial;
        let statements = new Uint32Vector(0xffff_ffff);
        let expressions = new Uint32Vector(0xffff_ffff);
        let phases = createList<PhaseUses>();
        let inputs = createList<InputUse>();
        statements.append(0);
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const site: borrow<Site> = rowAt(tree.statements, i).site;
            for (let j: uint32 = 0; j < rowCount(site.phases); j += 1) {
                appendRow(phases, new PhaseUses());
            }
            statements.append(rowCount(phases));
        }
        expressions.append(rowCount(phases));
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const site: borrow<Site> = rowAt(tree.expressions, i).site;
            appendRow(inputs, new InputUse(new ExpressionRef(tree.owner, i), site));
            for (let j: uint32 = 0; j < rowCount(site.phases); j += 1) {
                appendRow(phases, new PhaseUses());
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

    private attach(
        this: mut<PhaseIndex>,
        tree: Structure,
        owner: Occurrence,
        list: List<Child>,
        invoke: Point | null,
    ): boolean {
        for (let i: uint32 = 0; i < rowCount(list); i += 1) {
            const edge = rowAt(list, i);
            const id = edge.expression;
            if (id.owner.serial !== this.serial || id.position >= rowCount(this.inputs)) {
                return false;
            }
            const take = edge.take;
            if (this.position(take) === null || (!sameNode(take.node, owner) && !sameNode(take.node, id))) {
                return false;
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
            }
            const old = rowAt(this.inputs, id.position).parent;
            let consume = invoke === null ? take : invoke;
            if (is<StatementRef>(owner)) {
                const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, owner.position).kind;
                if (is<Store<Child>>(kind) && kind.value.expression.position === id.position) {
                    consume = kind.install;
                }
            }
            const phase = this.position(consume);
            if (phase === null || old !== null) {
                return false;
            }
            editRow(this.inputs, id.position).parent = owner;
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

    link(this: mut<PhaseIndex>, code: Verified): boolean {
        const tree = code.body.structure();
        if (rowCount(tree.links) !== code.body.operationCount()) {
            return false;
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
            if (is<ExpressionRef>(node) && code.reached(op)) {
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
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const statement = rowAt(tree.statements, i);
            const children = statementInputs(statement);
            if (!this.attach(tree, new StatementRef(tree.owner, i), children, null)) {
                return false;
            }
            const kind: borrow<StatementKind<Child, Pause, Point>> = statement.kind;
            if (is<Store<Child>>(kind)) {
                if (this.at(kind.install).operations.count() === 1) {
                    const id = this.at(kind.install).operations.at(0);
                    const work = code.body.row(id).operation;
                    if (is<Write>(work)) {
                        editRow(this.inputs, kind.place.expression.position).location(work.place);
                    }
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const row = rowAt(tree.expressions, i);
            const node = new ExpressionRef(tree.owner, i);
            const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
            const invoke = is<InvokeValue<Child, Target>>(kind) ? kind.invoke : null;
            if (invoke !== null && !sameNode(invoke.node, node)) {
                return false;
            }
            const children = expressionInputs(row);
            if (!this.attach(tree, node, children, invoke)) {
                return false;
            }
        }
        return this.rooted();
    }
}

// Selector reads precede their place in verified order and belong to that
// address. They are not additional arguments to the parent operation.
function selectors(body: Body, id: PlaceId): uint32 {
    const steps = body.place(id).steps;
    let n: uint32 = 0;
    for (let i: uint32 = 0; i < steps.count; i += 1) {
        if (is<ElementStep>(body.step(body.at(steps, i)))) {
            n += 1;
        }
    }
    return n;
}

function operandIds(code: Verified, id: OperationId): IdList<Use> {
    let ids = new IdList<Use>();
    const op = code.body.row(id).operation;
    const run = code.uses(id);
    const first: uint32 = is<Write>(op) ? selectors(code.body, op.place) : 0;
    for (let i = first; i < run.count; i += 1) {
        const key = code.at(run, i);
        const use = code.use(key);
        if (use.action.same(usePut) || use.action.same(useEnd)) {
            continue;
        }
        const subject = use.subject;
        if (is<Id<Place>>(subject)) {
            const count = selectors(code.body, subject);
            if (count > ids.count()) {
                throw new Error("Missing verified address input");
            }
            const remaining = ids.count() - count;
            ids.truncate(remaining);
        }
        ids.append(key);
    }
    if (is<Bound>(op) && ids.count() === 2) {
        const tree = code.body.structure();
        const owner = tree.link(id).point.node;
        if (is<StatementRef>(owner) && is<PatternCheck<Child>>(rowAt(tree.statements, owner.position).kind)) {
            onlyFinal(ids);
        } else if (is<ExpressionRef>(owner)) {
            ids.truncate(1);
        }
    }
    return move(ids);
}

function matchesRead(code: Verified, read: Read, id: PlaceId): boolean {
    const tree = code.body.structure();
    const root = read.root;
    const actual = code.body.place(id).root;
    if (is<BindingRef>(root)) {
        return (
            root.owner.serial === tree.owner.serial &&
            root.position < rowCount(tree.bindings) &&
            is<Id<Slot>>(actual) &&
            rowAt(tree.bindings, root.position).slot.same(actual)
        );
    }
    return !is<Id<Slot>>(actual) && root.same(actual);
}

// Fillers identifies a unique operation. At a join the supplier is instead
// the expression that installed every incoming value of the whole slot.
class Producers {
    readonly makers: borrow<Fillers, makers>;
    readonly joined: Uint32Vector;

    constructor(code: Verified, makers: Fillers) {
        this.makers = makers;
        const tree = code.body.structure();
        let joined = zeros(code.body.slotCount());
        const conflict: uint32 = 0xffff_ffff;
        for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
            const id = new Id<OperationRow>(i);
            if (!code.reached(id)) {
                continue;
            }
            const op = code.body.row(id).operation;
            if (is<Parts>(op)) {
                const slots = partSlots(code.body, op);
                for (let j: uint32 = 0; j < slots.count(); j += 1) {
                    joined.replace(slots.at(j).position, conflict);
                }
                continue;
            }
            if (is<Borrow>(op) && op.access.mutable()) {
                const lent = wholeSlot(code.body, op.place);
                if (lent !== null) {
                    joined.replace(lent.position, conflict);
                }
            }
            const slot = filled(code.body, op);
            if (slot === null || makers.source(slot) !== null) {
                continue;
            }
            const at = tree.link(id).point;
            const node = at.node;
            const previous = joined.at(slot.position);
            if (is<Write>(op) && is<ExpressionRef>(node) && (previous === 0 || previous === node.position + 1)) {
                const row = rowAt(tree.expressions, node.position);
                if (is<Install>(rowAt(row.site.phases, at.phase))) {
                    joined.replace(slot.position, node.position + 1);
                    continue;
                }
            }
            joined.replace(slot.position, conflict);
        }
        this.joined = move(joined);
    }
}

// An operand can name a temporary instead of the expression's original
// place. Follow the consuming parent's conversions only to this exact child.
function supplies(code: Verified, sources: Producers, edge: Child, slot: SlotId, loan: boolean): boolean {
    const tree = code.body.structure();
    const owner = edge.take.node;
    if (
        loan &&
        (!is<ExpressionRef>(owner) ||
            !is<Handoff>(rowAt(rowAt(tree.expressions, owner.position).site.phases, edge.take.phase)))
    ) {
        return false;
    }
    const row = rowAt(tree.expressions, edge.expression.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    let before = edge.take.phase;
    let at: Taken = slot;
    while (is<Id<Slot>>(at)) {
        if (!isTemporary(code.body.slot(at))) {
            return false;
        }
        const source = sources.makers.source(at);
        if (source === null) {
            return (
                code.body.slot(at).content.owned() &&
                sources.joined.at(at.position) === edge.expression.position + 1 &&
                is<Conditional<Child> | ShortCircuit<Child> | Coalesce<Child>>(kind)
            );
        }
        const point = tree.link(source).point;
        if (!code.reached(source) || (sameNode(point.node, owner) && point.phase >= before)) {
            return false;
        }
        const op = code.body.row(source).operation;
        if (sameNode(point.node, edge.expression)) {
            if (!code.body.slot(at).content.owned()) {
                return false;
            }
            if (is<Read>(kind)) {
                return is<Copy>(op) && matchesRead(code, kind, op.place);
            }
            return !is<Literal>(kind) || (is<Write>(op) && is<Id<Constant>>(op.value) && kind.constant.same(op.value));
        }
        if (!loan || !is<ExpressionRef>(owner) || !sameNode(point.node, owner)) {
            return false;
        }
        const phase = rowAt(rowAt(tree.expressions, owner.position).site.phases, point.phase);
        if (is<Borrow>(op) && is<Acquire>(phase) && before === edge.take.phase && op.access.read()) {
            const value = wholeSlot(code.body, op.place);
            if (value === null || !code.body.slot(value).content.owned()) {
                return false;
            }
            at = value;
        } else if (is<Write>(op) && is<Install>(phase) && is<Id<Constant>>(op.value)) {
            at = op.value;
        } else if (is<Widen>(op) && is<ConvertPhase>(phase) && before < edge.take.phase) {
            at = op.value;
        } else {
            return false;
        }
        before = point.phase;
    }
    return is<Literal>(kind) && is<Id<Constant>>(at) && kind.constant.same(at);
}

function accepts(code: Verified, sources: Producers, edge: Child, use: Use): boolean {
    const tree = code.body.structure();
    const row = rowAt(tree.expressions, edge.expression.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    const subject = use.subject;
    if (is<Id<Constant>>(subject)) {
        return !is<Literal>(kind) || kind.constant.same(subject);
    }
    if (is<Id<Place>>(subject)) {
        if (!is<Read>(kind) || matchesRead(code, kind, subject)) {
            return true;
        }
        const slot = wholeSlot(code.body, subject);
        return slot !== null && supplies(code, sources, edge, slot, false);
    }
    if (!use.action.same(useTake) || edge.mode.same(use.access)) {
        return true;
    }
    return (
        edge.mode.owned() && use.access.read() && is<Id<Slot>>(subject) && supplies(code, sources, edge, subject, true)
    );
}

function updateOperand(code: Verified, makers: Fillers, at: Point, op: Arithmetic): boolean {
    const owner = at.node;
    const tree = code.body.structure();
    if (!is<StatementRef>(owner) || !is<Id<Place>>(op.left)) {
        return false;
    }
    const row = rowAt(tree.statements, owner.position);
    const kind: borrow<StatementKind<Child, Pause, Point>> = row.kind;
    if (
        !is<Update<Child>>(kind) ||
        kind.compute.phase !== at.phase ||
        !kind.operation.operator.same(op.operator) ||
        !kind.operation.domain.same(op.domain) ||
        !kind.operation.policy.same(op.policy)
    ) {
        return false;
    }
    const slot = wholeSlot(code.body, op.left);
    const source = slot === null ? null : makers.source(slot);
    if (source === null || !is<Copy>(code.body.row(source).operation)) {
        return false;
    }
    const point = tree.link(source).point;
    return sameNode(point.node, owner) && sameNode(kind.old.node, owner) && point.phase === kind.old.phase;
}

function installation(code: Verified, makers: Fillers, at: Point, call: Call, child: Child): boolean {
    const tree = code.body.structure();
    const id = at.node;
    const target = call.target;
    if (
        !is<ExpressionRef>(id) ||
        !is<MachineTarget>(target) ||
        !is<ListAction>(target.operation) ||
        call.result !== null
    ) {
        return false;
    }
    const row = rowAt(tree.expressions, id.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    if (
        !is<Construct<Child>>(kind) ||
        kind.receiver.position >= rowCount(tree.bindings) ||
        call.inputs.count < 2 ||
        !is<Install>(rowAt(row.site.phases, at.phase))
    ) {
        return false;
    }
    const loan = code.body.taken(code.body.at(call.inputs, 0));
    if (!is<Id<Slot>>(loan)) {
        return false;
    }
    const grant = makers.loan(loan);
    if (grant === null || !grant.access.mutable()) {
        return false;
    }
    const root = wholeSlot(code.body, grant.place);
    if (root === null || !root.same(rowAt(tree.bindings, kind.receiver.position).slot)) {
        return false;
    }
    const action = target.operation.action;
    for (let i: uint32 = 0; i < rowCount(kind.parts); i += 1) {
        const part = rowAt(kind.parts, i);
        if (is<Initializer<Child>>(part) && part.install.phase === at.phase) {
            return (
                listPush.same(action) &&
                call.inputs.count === 2 &&
                part.value.expression.position === child.expression.position
            );
        }
        if (is<AppendRange<Child>>(part) && part.install.phase === at.phase) {
            return (
                (listAppend.same(action) || listAppendOwned.same(action)) &&
                call.inputs.count === 3 &&
                part.source.expression.position === child.expression.position &&
                is<Id<Constant>>(code.body.taken(code.body.at(call.inputs, 1)))
            );
        }
    }
    return false;
}

function onlyFinal(ids: mut<IdList<Use>>): void {
    const written = ids.at(ids.count() - 1);
    ids.truncate(0);
    ids.append(written);
}

function bindOperands(
    code: Verified,
    sources: Producers,
    consumers: List<Child>,
    operations: IdList<OperationRow>,
    inputs: mut<List<InputUse>>,
): boolean {
    const count = rowCount(consumers);
    if (count === 0) {
        return true;
    }
    let cursor: uint32 = 0;
    for (let i: uint32 = 0; i < operations.count(); i += 1) {
        const id = operations.at(i);
        if (!code.reached(id)) {
            continue;
        }
        const operation = code.body.row(id).operation;
        let ids = operandIds(code, id);
        if (is<Call>(operation)) {
            const size = is<ValueTarget>(operation.target) ? operation.inputs.count + 1 : operation.inputs.count;
            if (ids.count() !== size || cursor !== 0) {
                return false;
            }
            if (count !== size) {
                const at = code.body.structure().link(id).point;
                if (count !== 1 || !installation(code, sources.makers, at, operation, rowAt(consumers, 0))) {
                    return false;
                }
                onlyFinal(ids);
            }
        } else if (is<Arithmetic>(operation) && ids.count() === 2 && count === 1) {
            if (!updateOperand(code, sources.makers, code.body.structure().link(id).point, operation)) {
                return false;
            }
            onlyFinal(ids);
        }
        if (ids.count() === 0) {
            continue;
        }
        if (cursor === count) {
            cursor = 0;
        }
        if (ids.count() > count - cursor) {
            return false;
        }
        for (let j: uint32 = 0; j < ids.count(); j += 1) {
            const edge = rowAt(consumers, cursor);
            const key = ids.at(j);
            const use = code.use(key);
            if (!accepts(code, sources, edge, use)) {
                return false;
            }
            const child = edge.expression.position;
            const subject = use.subject;
            if (is<Id<Place>>(subject) && rowAt(inputs, child).place === null) {
                editRow(inputs, child).location(subject);
            }
            editRow(inputs, child).uses.append(key);
            cursor += 1;
        }
    }
    return cursor === 0 || cursor === count;
}

// At a use, an address retains its root and the slots that supply its
// selectors. Follow certified parent grants only while the loan needs them.
class Dependencies {
    private seen: Uint32Vector;
    private epoch: uint32;
    private pending: IdList<Slot>;

    constructor(size: uint32) {
        this.seen = zeros(size);
        this.epoch = 0;
        this.pending = new IdList<Slot>();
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
                this.slot(index);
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

    collect(this: mut<Dependencies>, code: Verified, makers: Fillers, use: Use): IdList<Slot> {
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
                        this.slot(index);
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
        while (this.pending.count() !== 0) {
            const slot = this.pending.pop();
            result.append(slot);
            const source = makers.source(slot);
            if (source !== null && code.reached(source)) {
                this.source(code.body, source);
            }
        }
        return move(result);
    }
}

export class PointUses {
    readonly valid: boolean;
    private readonly table: PhaseIndex;
    private readonly dependencies: List<IdList<Slot>>;

    constructor(code: Verified) {
        let table = new PhaseIndex(code.body.structure());
        let valid = table.link(code);
        const makers = new Fillers(code.body);
        if (valid) {
            const sources = new Producers(code, makers);
            for (let i: uint32 = 0; i < rowCount(table.phases); i += 1) {
                const phase = rowAt(table.phases, i);
                if (!bindOperands(code, sources, phase.children, phase.operations, table.inputs)) {
                    valid = false;
                    break;
                }
            }
        }
        let rows = createList<IdList<Slot>>();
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

    supporting(use: Id<Use>): borrow<IdList<Slot>, this> {
        return rowAt(this.dependencies, use.position);
    }
}
