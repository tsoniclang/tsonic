import { Narrowings } from "./narrowing.js";
import type { Constant, ConstantId } from "../../../core/storage/constant.js";
import type { Body } from "../../../core/bodies/body.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { behind } from "../../../core/bodies/fillers.js";
import { Copy, Write } from "../../../core/operations/transfer.js";
import type { Block } from "../../../core/storage/block.js";
import { InputSlot, isLocal, type SlotId } from "../../../core/storage/slot.js";
import { Id } from "../../../base/identity/id.js";
import {
    CallPoints,
    AppendRange,
    ArmInstalls,
    ArmValue,
    Call as InvocationNode,
    Cast,
    Coalesce,
    Compare,
    Conditional,
    Construct,
    type ConstructionPart,
    Element,
    type ExpressionKind,
    Field,
    FieldGroup,
    Fill,
    FunctionValue,
    Initializer,
    Interpolate,
    Literal,
    Member,
    Negate,
    Prefix,
    Projection,
    Read,
    Scalar,
    SharedField,
    ShortCircuit,
    Start,
    ThroughLoan,
    TypeTest,
    Wait,
} from "../../../core/bodies/expressions.js";
import { expressionInputs } from "../../../core/bodies/children.js";
import { type Child, OpenQuotation, OpenScalar, type Pause } from "../../../core/bodies/links.js";
import {
    TraversalBounds,
    LoopControl,
    LoopTest,
    SplitBindings,
    Arm,
    ArmRoute,
    Branch,
    BreakLoop,
    Choose,
    CloseBody,
    ContinueLoop,
    Cursor,
    Declare,
    Destructure,
    Elements,
    Evaluate,
    Handler,
    Loop,
    Offer,
    Part,
    PatternCheck,
    PatternDelivery,
    Producer,
    Protected,
    ProtectedOffers,
    ProtectedParts,
    type Protocol,
    ReturnValue,
    Scalars,
    Sequence,
    Split,
    type StatementKind,
    Store,
    StorePoints,
    StoreCondition,
    StoreOperand,
    ThrowValue,
    Traversal,
    Update,
    UpdatePoints,
} from "../../../core/bodies/statements.js";
import {
    BindingRef,
    type BodyStamp,
    ExpressionRef,
    Install,
    Point,
    sameNode,
    samePoint,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import { EvaluationTarget, type Target as ProofTarget } from "../../../core/operations/call.js";
import { Advance, Choose as Decision } from "../../../core/operations/control.js";
import { taskPrefix } from "./reachability.js";
import { Members } from "./members.js";
import type { BodyId, ClosureKey, InstanceKey } from "../../../core/storage/key.js";
import { roleImplicitCopy, roleResult } from "../../../core/storage/origin.js";
import { Error, type borrow, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { siteOf } from "../../rows/program.js";
import { SelectionIssue } from "../selection/facts.js";
import type { StorageUses } from "../selection/storage.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import type { Suppliers } from "../selection/suppliers.js";
import type { TaskFields } from "../selection/task-fields.js";
import { bindPlan } from "./plans.js";
import { taskLoss } from "./delivery.js";
import type { ReadyTasks } from "../selection/ready.js";
import {
    AsyncSequence,
    BodyIdentity,
    ConstructorBody,
    Definition,
    Device,
    Execution,
    type Binding,
    Executor,
    Expression,
    ExpressionSite,
    Calculation,
    type PublishedExpression,
    Forward,
    Submissions,
    type Form,
    Implicit,
    Invocation,
    Ordinary,
    Result,
    ReturnConvention,
    SelectedBody,
    SelectedRows,
    SequenceBody,
    EntryInputs,
    InputHome,
    Signature,
    Statement,
    Task,
} from "../control/bodies.js";
import { Departures } from "./departures.js";
import { Computed, SymbolicLiteral, type ItemDelivery, type Suspension, type Use } from "../control/events.js";
import { Counting, type CountedLoop } from "../selection/counting.js";
import type { Observations } from "./observations.js";
import { deviceText, invocation } from "./invocations.js";
import {
    formalMode,
    heldUpdate,
    itemDelivery,
    missingSupply,
    orderedUse,
    savesWithin,
    strictOperands,
    useOf,
} from "./operands.js";

type SourceExpression = ExpressionKind<Child, ProofTarget, Pause> | OpenScalar | OpenQuotation;
type ClosedExpression = PublishedExpression;
type SourceStatement = StatementKind<Child, Pause, Point>;
type ClosedStatement = StatementKind<Use, Suspension, ItemDelivery>;

function binding(view: Observations, id: BindingRef): BindingRef {
    const local = rowAt(view.code.body.structure().bindings, id.position);
    return view.binding(local.slot);
}

function ref(view: Observations, id: StatementRef): StatementRef {
    return new StatementRef(view.owner, id.position);
}

function optionalRef(view: Observations, id: StatementRef | null): StatementRef | null {
    return id === null ? null : ref(view, id);
}

function optional(view: Observations, input: Child | null): Use | null {
    return input === null ? null : useOf(view, input);
}

function operands(view: Observations, children: List<Child>): List<Use> {
    let result = createList<Use>();
    for (let i: uint32 = 0; i < rowCount(children); i += 1) {
        appendRow(result, useOf(view, rowAt(children, i)));
    }
    return move(result);
}

function sequence(view: Observations, value: Sequence): Sequence {
    let children = createList<StatementRef>();
    for (let i: uint32 = 0; i < rowCount(value.children); i += 1) {
        appendRow(children, ref(view, rowAt(value.children, i)));
    }
    const scope = new ScopeRef(view.owner, value.scope.position);
    return new Sequence(scope, move(children), view.point(value.enter), view.point(value.fallthrough));
}

function unpack(view: Observations, value: Destructure<Child>): Destructure<Use> {
    let parts = createList<Part<Use>>();
    for (let i: uint32 = 0; i < rowCount(value.parts); i += 1) {
        const part = rowAt(value.parts, i);
        const target = view.part(part.binding);
        appendRow(
            parts,
            new Part<Use>(part.field, optional(view, part.selector), target, part.rest, view.point(part.acquire)),
        );
    }
    const count = value.count;
    const skipped = value.skipped;
    return new Destructure<Use>(
        useOf(view, value.source),
        move(parts),
        view.point(value.complete),
        count === null ? null : binding(view, count),
        skipped === null ? null : binding(view, skipped),
    );
}

function labels(view: Observations, constants: List<ConstantId> | null): List<ConstantId> | null {
    if (constants === null) {
        return null;
    }
    let result = createList<ConstantId>();
    for (let i: uint32 = 0; i < rowCount(constants); i += 1) {
        const value = view.literal(rowAt(constants, i), null);
        if (!is<Id<Constant>>(value)) {
            return null;
        }
        appendRow(result, value);
    }
    return move(result);
}

function labelPoints(view: Observations, arm: Arm<Child>): List<Point> | null {
    const points: borrow<List<Point> | null> = arm.labelPoints;
    if (points === null) {
        return null;
    }
    let result = createList<Point>();
    for (let i: uint32 = 0; i < rowCount(points); i += 1) {
        appendRow(result, view.point(rowAt(points, i)));
    }
    // A constant can still have operands, for example a named constant plus one.
    const tree = view.code.body.structure();
    let pending = createList<ExpressionRef>();
    for (let i: uint32 = 0; i < rowCount(arm.keys); i += 1) {
        appendRow(pending, rowAt(arm.keys, i).expression);
        while (rowCount(pending) !== 0) {
            const id = popRow(pending);
            const row = rowAt(tree.expressions, id.position);
            for (let j: uint32 = 0; j < rowCount(row.site.phases); j += 1) {
                appendRow(result, view.point(new Point(id, j)));
            }
            const inputs = expressionInputs(row);
            for (let j = rowCount(inputs); j !== 0; j -= 1) {
                appendRow(pending, rowAt(inputs, j - 1).expression);
            }
        }
    }
    return move(result);
}

function choose(view: Observations, value: Choose<Child>): Choose<Use> {
    let arms = createList<Arm<Use>>();
    for (let i: uint32 = 0; i < rowCount(value.arms); i += 1) {
        const part = rowAt(value.arms, i);
        const values = labels(view, part.constants);
        const points = values === null ? null : labelPoints(view, part);
        appendRow(
            arms,
            new Arm<Use>(
                operands(view, part.keys),
                optional(view, part.guard),
                new ArmRoute(part.decision === null ? null : view.point(part.decision), ref(view, part.body)),
                move(values),
                move(points),
            ),
        );
    }
    return new Choose<Use>(useOf(view, value.subject), move(arms), optionalRef(view, value.miss));
}

function requestSource(view: Observations, at: Point): SlotId | null {
    for (let i: uint32 = 0; i < view.points.count(at); i += 1) {
        const op = view.code.body.row(view.points.operation(at, i)).operation;
        if (is<Advance>(op)) {
            return op.source;
        }
    }
    return null;
}

function protocol(view: Observations, value: Protocol<Child>, request: Point): Protocol<Use> {
    const slot = requestSource(view, request);
    const progress = slot === null ? null : view.progress(view.binding(slot));
    if (is<Elements>(value)) {
        const index = value.index;
        return new Elements(index === null ? progress : binding(view, index));
    }
    if (is<Cursor<Child>>(value)) {
        return new Cursor<Use>(useOf(view, value.advance));
    }
    if (is<Scalars>(value)) {
        return new Scalars(progress);
    }
    return new Producer();
}

function matchingSource(view: Observations, loop: Traversal<Child, Pause, Point>, source: Use): boolean {
    const saved = source.save;
    if (is<Cursor<Child>>(loop.protocol)) {
        const at = loop.protocol.advance.expression;
        const row = rowAt(view.code.body.structure().expressions, at.position);
        if (!is<InvocationNode<Child, ProofTarget>>(row.kind) || row.kind.receiver === null || saved === null) {
            return false;
        }
        const place = view.place(row.kind.receiver.expression);
        return (
            place !== null &&
            is<BindingRef>(place.root) &&
            place.root.position === saved.position &&
            rowCount(place.path) === 0
        );
    }
    const slot = requestSource(view, loop.request);
    if (slot === null) {
        return false;
    }
    const requested = view.binding(slot);
    if (view.code.body.slot(slot).content.owned()) {
        return saved !== null && saved.position === requested.position;
    }
    // A temporary collection can supply the saved owner of a borrowed view.
    return view.progress(requested) === null || saved !== null;
}

function traversal(exits: Departures, op: Traversal<Child, Pause, Point>): Traversal<Use, Suspension, ItemDelivery> {
    const view: borrow<Observations> = exits.view;
    const waiting = op.waiting;
    return new Traversal<Use, Suspension, ItemDelivery>(
        useOf(view, op.source),
        protocol(view, op.protocol, op.request),
        waiting === null ? null : exits.suspension(waiting),
        new TraversalBounds<ItemDelivery>(
            view.point(op.request),
            binding(view, op.item),
            itemDelivery(view, op.deliver),
            view.point(op.exhausted),
            new LoopControl(ref(view, op.body), view.point(op.onContinue), view.point(op.onBreak), op.label),
        ),
        optional(view, op.close),
    );
}

function handler(view: Observations, source: Handler | null): Handler | null {
    if (source === null) {
        return null;
    }
    const error = source.error;
    return new Handler(error === null ? null : binding(view, error), ref(view, source.body));
}

function statement(exits: Departures, op: SourceStatement): ClosedStatement {
    const view: borrow<Observations> = exits.view;
    if (is<Sequence>(op)) {
        return sequence(view, op);
    }
    if (is<Evaluate<Child>>(op)) {
        return new Evaluate<Use>(useOf(view, op.value));
    }
    if (is<Declare<Child>>(op)) {
        return new Declare<Use>(binding(view, op.binding), optional(view, op.initial), view.point(op.complete));
    }
    if (is<Destructure<Child>>(op)) {
        return unpack(view, op);
    }
    if (is<PatternCheck<Child>>(op)) {
        const delivery = op.delivery;
        const selected =
            delivery === null
                ? null
                : new PatternDelivery(
                      binding(view, delivery.staged),
                      binding(view, delivery.binding),
                      view.point(delivery.acquire),
                  );
        return new PatternCheck<Use>(useOf(view, op.limit), op.index, view.point(op.check), selected);
    }
    if (is<Store<Child>>(op)) {
        const old = op.condition;
        const condition =
            old === null
                ? null
                : new StoreCondition(view.point(old.old), old.presence, view.point(old.decision), old.when);
        const previous = op.previous;
        return new Store<Use>(
            useOf(view, op.place),
            useOf(view, op.value),
            new StorePoints(view.point(op.replace), view.point(op.install)),
            condition,
            previous === null ? null : new StoreOperand(view.point(previous.old), binding(view, previous.saved)),
        );
    }
    if (is<Update<Child>>(op)) {
        return new Update<Use>(
            useOf(view, op.place),
            view.point(op.old),
            useOf(view, op.right),
            op.operation,
            new UpdatePoints(
                view.point(op.compute),
                view.point(op.replace),
                view.point(op.install),
                heldUpdate(view, op.saved),
            ),
        );
    }
    if (is<Split<Child>>(op)) {
        return new Split<Use>(
            useOf(view, op.source),
            useOf(view, op.at),
            new SplitBindings(binding(view, op.left), binding(view, op.right), op.mode),
            view.point(op.begin),
            view.point(op.end),
        );
    }
    if (is<Branch<Child>>(op)) {
        return new Branch<Use>(useOf(view, op.test), ref(view, op.yes), optionalRef(view, op.no));
    }
    if (is<Choose<Child>>(op)) {
        return choose(view, op);
    }
    if (is<Loop<Child>>(op)) {
        const exhausted = op.exhausted;
        return new Loop<Use>(
            optionalRef(view, op.initial),
            optional(view, op.test),
            new LoopTest(op.testAfterBody, exhausted === null ? null : view.point(exhausted)),
            new LoopControl(ref(view, op.body), view.point(op.onContinue), view.point(op.onBreak), op.label),
            optionalRef(view, op.step),
        );
    }
    if (is<Traversal<Child, Pause, Point>>(op)) {
        return traversal(exits, op);
    }
    if (is<Protected>(op)) {
        const parts = new ProtectedParts(
            ref(view, op.body),
            handler(view, op.handler),
            optionalRef(view, op.finalizer),
            op.pending === null ? null : binding(view, op.pending),
        );
        const offers = new ProtectedOffers(
            exits.offers(op.body),
            exits.offers(op.handler === null ? null : op.handler.body),
        );
        return new Protected(parts, offers, view.point(op.after));
    }
    if (is<ReturnValue<Child>>(op)) {
        return new ReturnValue<Use>(
            optional(view, op.value),
            view.point(op.leave),
            op.install === null ? null : view.point(op.install),
        );
    }
    if (is<ThrowValue<Child>>(op)) {
        return new ThrowValue<Use>(useOf(view, op.error), view.point(op.leave));
    }
    if (is<BreakLoop>(op)) {
        return new BreakLoop(ref(view, op.loop), view.point(op.leave));
    }
    if (is<ContinueLoop>(op)) {
        return new ContinueLoop(ref(view, op.loop), view.point(op.leave));
    }
    if (is<CloseBody>(op)) {
        return new CloseBody(view.point(op.leave));
    }
    return new Offer<Use, Suspension>(useOf(view, op.value), view.point(op.transfer), exits.suspension(op.waiting));
}

function projection(view: Observations, op: Projection<Child>): Projection<Use> {
    const acquire = op.acquire === null ? null : view.point(op.acquire);
    const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = op.part;
    if (is<Element<Child>>(part)) {
        return new Projection<Use>(
            useOf(view, op.base),
            new Element<Use>(useOf(view, part.selector), view.point(part.bounds)),
            acquire,
        );
    }
    if (is<SharedField>(part)) {
        let members = createList<Member>();
        for (let i: uint32 = 0; i < rowCount(part.members); i += 1) {
            appendRow(members, rowAt(part.members, i));
        }
        return new Projection<Use>(useOf(view, op.base), new SharedField(part.name, part.type, move(members)), acquire);
    }
    if (is<Field>(part)) {
        return new Projection<Use>(useOf(view, op.base), new Field(part.position), acquire);
    }
    if (is<ArmValue>(part)) {
        return new Projection<Use>(useOf(view, op.base), new ArmValue(part.type), acquire);
    }
    return new Projection<Use>(useOf(view, op.base), new ThroughLoan(), acquire);
}

function initializer(view: Observations, value: Initializer<Child>): Initializer<Use> {
    return new Initializer<Use>(value.position, useOf(view, value.value), view.point(value.install));
}

function construct(
    view: Observations,
    known: mut<Uint32Vector>,
    id: ExpressionRef,
    value: Construct<Child>,
): Construct<Use> | SelectionIssue {
    let parts = createList<ConstructionPart<Use>>();
    let saved: Point | null = null;
    for (let i = rowCount(value.parts); i !== 0; i -= 1) {
        const item = rowAt(value.parts, i - 1);
        if (is<Initializer<Child>>(item)) {
            const later = saved !== null && samePoint(saved, item.install);
            const input = orderedUse(view, item.value, later, null);
            if (input === null) {
                return missingObservation(view, id);
            }
            saved = later || (i > 1 && savesWithin(view, known, input)) ? item.install : null;
            appendRow<ConstructionPart<Use>>(
                parts,
                new Initializer<Use>(item.position, move(input), view.point(item.install)),
            );
            continue;
        }
        saved = null;
        if (is<AppendRange<Child>>(item)) {
            appendRow<ConstructionPart<Use>>(
                parts,
                new AppendRange<Use>(useOf(view, item.source), item.remaining, view.point(item.install), item.whole),
            );
        } else {
            let fields = createList<Initializer<Use>>();
            for (let j: uint32 = 0; j < rowCount(item.fields); j += 1) {
                appendRow(fields, initializer(view, rowAt(item.fields, j)));
            }
            let unpacked = createList<BindingRef>();
            for (let j: uint32 = 0; j < rowCount(item.parts); j += 1) {
                appendRow(unpacked, binding(view, rowAt(item.parts, j)));
            }
            const group = new FieldGroup<Use>(
                useOf(view, item.source),
                binding(view, item.binding),
                move(fields),
                move(unpacked),
            );
            appendRow<ConstructionPart<Use>>(parts, move(group));
        }
    }
    let ordered = createList<ConstructionPart<Use>>();
    while (rowCount(parts) !== 0) {
        appendRow(ordered, popRow(parts));
    }
    return new Construct<Use>(binding(view, value.receiver), move(ordered), view.point(value.complete));
}

// Check the named write against the proof block for this answer, including a missing write.
// An inner choice owns its own installation even when it delivers this arm's value.
function matchesInstall(view: Observations, id: ExpressionRef, block: Block, point: Point | null): boolean {
    const body: borrow<Body> = view.code.body;
    const tree = body.structure();
    let found = false;
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const operation = body.operation(block, i);
        const row = body.row(operation);
        if (!row.origin.role.same(roleResult) || !is<Write>(row.operation)) {
            continue;
        }
        const link = tree.link(operation).point;
        if (!sameNode(link.node, id)) {
            continue;
        }
        if (found || point === null || !samePoint(point, link)) {
            return false;
        }
        const expression = rowAt(tree.expressions, id.position);
        if (!is<Install>(rowAt(expression.site.phases, point.phase)) || view.points.count(point) !== 1) {
            return false;
        }
        found = true;
    }
    return found === (point !== null);
}

function matchingArms(view: Observations, id: ExpressionRef, test: Child, pair: ArmInstalls): boolean {
    const decision = test.decision;
    if (decision === null || view.points.count(decision) !== 1) {
        return false;
    }
    const operation = view.code.body.row(view.points.operation(decision, 0)).operation;
    if (!is<Decision>(operation)) {
        return false;
    }
    if (pair.yes !== null && pair.no !== null && samePoint(pair.yes, pair.no)) {
        return false;
    }
    return matchesInstall(view, id, operation.yes, pair.yes) && matchesInstall(view, id, operation.no, pair.no);
}

function installations(view: Observations, pair: ArmInstalls): ArmInstalls {
    return new ArmInstalls(
        pair.yes === null ? null : view.point(pair.yes),
        pair.no === null ? null : view.point(pair.no),
    );
}

function missingObservation(view: Observations, id: ExpressionRef): SelectionIssue {
    const origin = rowAt(view.code.body.structure().expressions, id.position).site.origin;
    return new SelectionIssue(
        null,
        "Missing result storage before a saved operand",
        siteOf(view.program, origin),
        null,
    );
}

function callExpression(
    view: Observations,
    known: mut<Uint32Vector>,
    id: ExpressionRef,
    op: InvocationNode<Child, ProofTarget>,
    call: owned<Invocation>,
): ClosedExpression | SelectionIssue {
    const inputs = strictOperands(view, known, op.inputs, call, op.receiver === null ? 0 : 1);
    if (inputs === null) {
        return missingObservation(view, id);
    }
    let saved = false;
    for (let i: uint32 = 0; (op.receiver !== null || op.callee !== null) && !saved && i < rowCount(inputs); i += 1) {
        saved = savesWithin(view, known, rowAt(inputs, i));
    }
    const receiver =
        op.receiver === null ? null : orderedUse(view, op.receiver, saved, formalMode(view.program, call, 0, true));
    if (op.receiver !== null && receiver === null) {
        return missingObservation(view, id);
    }
    saved = saved || (op.callee !== null && receiver !== null && savesWithin(view, known, receiver));
    const callee = op.callee === null ? null : orderedUse(view, op.callee, saved, null);
    if (op.callee !== null && callee === null) {
        return missingObservation(view, id);
    }
    return new InvocationNode<Use, Invocation>(
        move(call),
        move(callee),
        move(receiver),
        move(inputs),
        new CallPoints(
            view.point(op.handoff),
            view.point(op.invoke),
            op.bounds === null ? null : view.point(op.bounds),
        ),
    );
}

function expression(
    exits: Departures,
    known: mut<Uint32Vector>,
    id: ExpressionRef,
    suppliers: Suppliers,
    storage: StorageUses,
): ClosedExpression | SelectionIssue | null {
    const view: borrow<Observations> = exits.view;
    const op: borrow<SourceExpression> = rowAt(view.code.body.structure().expressions, id.position).kind;
    if (is<OpenQuotation>(op)) {
        // A quotation is an input of compile-time evaluation only.
        return null;
    }
    if (is<OpenScalar>(op)) {
        if (!view.writing) {
            throw new Error("An executable body contains an unresolved calculation");
        }
        const right = optional(view, op.right);
        const left = orderedUse(view, op.left, right !== null && savesWithin(view, known, right), null);
        if (left === null) {
            return missingObservation(view, id);
        }
        const compute = op.right === null ? op.left.take : op.right.take;
        return new Calculation(move(left), op.operation, move(right), view.point(compute));
    }
    const text = deviceText(view, id);
    if (text !== null) {
        return text;
    }
    if (is<Literal>(op)) {
        const install = op.install === null ? null : view.point(op.install);
        const value = view.literal(op.constant, install);
        return is<Id<Constant>>(value) ? new Literal(value, install) : value;
    }
    if (is<Read>(op)) {
        const root = op.root;
        return new Read(
            is<BindingRef>(root) ? view.read(id, root) : root,
            op.acquire === null ? null : view.point(op.acquire),
        );
    }
    if (is<Projection<Child>>(op)) {
        return projection(view, op);
    }
    if (is<TypeTest<Child>>(op)) {
        let types = createList<TypeId>();
        for (let i: uint32 = 0; i < rowCount(op.types); i += 1) {
            appendRow(types, rowAt(op.types, i));
        }
        return new TypeTest<Use>(useOf(view, op.value), move(types));
    }
    if (is<Cast<Child>>(op)) {
        return new Cast<Use>(useOf(view, op.value), op.numeric, op.delivery);
    }
    if (is<Scalar<Child>>(op)) {
        const right = optional(view, op.right);
        const left = orderedUse(view, op.left, right !== null && savesWithin(view, known, right), null);
        if (left === null) {
            return missingObservation(view, id);
        }
        return new Scalar<Use>(move(left), op.operation, move(right), view.point(op.compute));
    }
    if (is<Negate<Child>>(op)) {
        return new Negate<Use>(useOf(view, op.value));
    }
    if (is<Compare<Child>>(op)) {
        const right = useOf(view, op.right);
        const left = orderedUse(view, op.left, savesWithin(view, known, right), null);
        if (left === null) {
            return missingObservation(view, id);
        }
        return new Compare<Use>(move(left), op.relation, op.subject, move(right));
    }
    if (is<Prefix<Child>>(op)) {
        return new Prefix<Use>(operands(view, op.effects), useOf(view, op.result));
    }
    if (is<Conditional<Child>>(op)) {
        return new Conditional<Use>(
            useOf(view, op.test),
            useOf(view, op.yes),
            useOf(view, op.no),
            installations(view, op.installs),
        );
    }
    if (is<ShortCircuit<Child>>(op)) {
        return new ShortCircuit<Use>(
            useOf(view, op.left),
            op.decisive,
            useOf(view, op.right),
            installations(view, op.installs),
        );
    }
    if (is<Coalesce<Child>>(op)) {
        return new Coalesce<Use>(
            useOf(view, op.left),
            useOf(view, op.fallback),
            op.acquire === null ? null : view.point(op.acquire),
            installations(view, op.installs),
        );
    }
    if (is<Construct<Child>>(op)) {
        return construct(view, known, id, op);
    }
    if (is<Fill>(op)) {
        return new Fill();
    }
    if (is<Interpolate<Child>>(op)) {
        const parts = strictOperands(view, known, op.parts, null, 0);
        return parts === null ? missingObservation(view, id) : new Interpolate<Use>(move(parts));
    }
    if (is<FunctionValue<Child>>(op)) {
        const stamp: borrow<BodyStamp | Members> = view.stamp;
        const target = is<Members>(stamp) ? stamp.functionValue(id.position) : op.functionId;
        if (target === null) {
            return missingObservation(view, id);
        }
        return new FunctionValue<Use>(target, operands(view, op.captures), view.point(op.complete));
    }
    if (is<InvocationNode<Child, ProofTarget>>(op)) {
        const target = op.target;
        if (view.writing && is<EvaluationTarget>(target) && !target.made) {
            const type = rowAt(view.code.body.structure().expressions, id.position).type;
            return new SymbolicLiteral(new Computed(view.local(id), type), view.point(op.invoke), id.position);
        }
        const call = invocation(view, id, suppliers, storage);
        if (call === null || is<SelectionIssue>(call)) {
            return call;
        }
        return callExpression(view, known, id, op, move(call));
    }
    if (is<Start<Child>>(op)) {
        return new Start<Use>(useOf(view, op.task), op.background);
    }
    if (is<Wait<Child, Pause>>(op)) {
        return new Wait<Use, Suspension>(useOf(view, op.task), exits.suspension(op.waiting));
    }
    return null;
}

function definition(view: Observations, id: BodyId): Definition {
    let actuals = createList<TypeId>();
    if (is<Id<ClosureKey>>(id)) {
        const row = view.program.closure(id);
        return new Definition(siteOf(view.program, row.origin), null, null, move(actuals));
    }
    const row = view.program.instance(id);
    const parameters = row.application.actuals;
    for (let i: uint32 = 0; i < parameters.count; i += 1) {
        appendRow(actuals, view.program.at(parameters, i));
    }
    return new Definition(siteOf(view.program, row.origin), row.name, row.application.owner, move(actuals));
}

function form(view: Observations, canSuspend: boolean): Form {
    const kind = view.selected.bodies.form(view.program, view.number);
    const receiver = kind.receiver;
    if (receiver !== null) {
        return new ConstructorBody(view.binding(receiver));
    }
    if (kind.yields) {
        return kind.waits ? new AsyncSequence() : new SequenceBody();
    }
    return kind.waits ? new Task(canSuspend ? taskPrefix(view) : null) : new Ordinary();
}

// Only the entry sequence itself owns these initializations. An ordinary
// local declaration has its own point, even when it copies the same input.
function entryHomes(view: Observations): List<InputHome> | null {
    const body: borrow<Body> = view.code.body;
    const tree = body.structure();
    const root = tree.root;
    const entry = rowAt(tree.statements, root.position);
    let initialized = zeros(body.slotCount());
    let homes = createList<InputHome>();
    for (let i: uint32 = 0; i < rowCount(entry.site.phases); i += 1) {
        const at = new Point(root, i);
        for (let j: uint32 = 0; j < view.points.count(at); j += 1) {
            const id = view.points.operation(at, j);
            const row = body.row(id);
            const op = row.operation;
            if (!is<Copy>(op) || !row.origin.role.same(roleImplicitCopy)) {
                continue;
            }
            const input = behind(body, op.place);
            if (input === null || body.place(op.place).steps.count !== 1 || !is<InputSlot>(body.slot(input).role)) {
                return null;
            }
            if (op.result.same(input)) {
                continue;
            }
            const destination = body.slot(op.result);
            if (!destination.content.owned() || !isLocal(destination) || initialized.at(op.result.position) !== 0) {
                return null;
            }
            initialized.replace(op.result.position, 1);
            appendRow(homes, new InputHome(view.binding(input), view.binding(op.result)));
        }
    }
    return move(homes);
}

function signature(view: Observations, id: BodyId, homes: owned<List<InputHome>>, storage: StorageUses): Signature {
    const output = is<Id<InstanceKey>>(id) ? view.program.instance(id).signature : view.program.closure(id).signature;
    const body: borrow<Body> = view.code.body;
    const loans = output.content.owned()
        ? null
        : storage.loans(view.selected.loans.nodes.slots.result(view.program, view.selected.bodies, view.number));
    const declaration =
        view.writing && body.rows.template !== null && is<Id<InstanceKey>>(id)
            ? view.program.rows.sourceOwner(id)
            : null;
    const origins =
        declaration === null
            ? output.origins
            : view.program.types.resultBindingId(view.program.rows.declaredSignature(declaration).type);
    const result = new Result(view.resultType(output.result), output.content, origins, loans);
    const convention = new ReturnConvention(result, view.fails);
    let receiver: BindingRef | null = null;
    let parameters = createList<BindingRef>();
    let captures = createList<BindingRef>();
    let implicit = createList<Implicit>();
    for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
        const input = view.binding(body.at(body.inputs, i));
        if (output.receiver && i === 0) {
            receiver = input;
        } else {
            appendRow(parameters, input);
        }
    }
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        appendRow(captures, view.binding(body.at(body.captures, i)));
    }
    if (!is<Device>(view.domain) && view.executor) {
        appendRow(implicit, new Implicit(new Executor(), new BindingRef(view.owner, body.slotCount())));
    }
    const inputs = new EntryInputs(receiver, move(parameters), move(homes));
    return new Signature(convention, move(inputs), move(captures), move(implicit));
}

function kernel(
    view: Observations,
    links: KernelLinks,
    key: ExpressionRef,
    kind: ClosedExpression,
): Forward | Submissions | null {
    if (is<Device>(view.domain)) {
        return null;
    }
    const number = view.selectedNumber;
    const forward = links.forward(number, key.position);
    if (forward !== null) {
        return new Forward(forward);
    }
    if (!is<InvocationNode<Use, Invocation>>(kind) || !links.submits(number, key.position)) {
        return null;
    }
    const offset: uint32 = kind.receiver === null ? 0 : 1;
    let launches = createList<uint32 | null>();
    for (let i: uint32 = 0; i < rowCount(kind.inputs); i += 1) {
        appendRow<uint32 | null>(launches, links.launch(number, key.position, i + offset));
    }
    return new Submissions(move(launches));
}

function exitIssue(view: Observations, name: Definition, exits: Departures): SelectionIssue {
    const tree = view.code.body.structure();
    const conflict = exits.conflict;
    if (conflict !== null) {
        const owner = conflict.node;
        const origin = is<ExpressionRef>(owner)
            ? rowAt(tree.expressions, owner.position).site.origin
            : rowAt(tree.statements, owner.position).site.origin;
        return new SelectionIssue(
            null,
            "Unassigned or conflicting effect at body exit",
            siteOf(view.program, origin),
            null,
        );
    }
    return new SelectionIssue(
        null,
        "Missing control transfer or unsupported continuation in selected body",
        name.site,
        null,
    );
}

function publishStatements(exits: Departures, locals: List<Binding>): List<Statement> | SelectionIssue {
    const view: borrow<Observations> = exits.view;
    const tree = view.code.body.structure();
    let counting: Counting | null = null;
    let statements = createList<Statement>();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const key = new StatementRef(tree.owner, i);
        const row = rowAt(tree.statements, i);
        const site = siteOf(view.program, row.site.origin);
        const kind = statement(exits, row.kind);
        const written: borrow<SourceStatement> = row.kind;
        const destination = is<Store<Child>>(written)
            ? written.place.expression
            : is<Update<Child>>(written)
              ? written.place.expression
              : null;
        if (destination !== null && view.place(destination) === null) {
            return new SelectionIssue(null, "Missing selected destination", site, null);
        }
        if (
            is<Traversal<Child, Pause, Point>>(row.kind) &&
            is<Traversal<Use, Suspension, ItemDelivery>>(kind) &&
            !matchingSource(view, row.kind, kind.source)
        ) {
            return new SelectionIssue(null, "Traversal request has no matching source", site, null);
        }
        let counted: CountedLoop | null = null;
        if (is<Loop<Child>>(row.kind) && row.kind.initial !== null && row.kind.step !== null) {
            if (counting === null) {
                counting = new Counting(view.code);
            }
            counted = counting.range(view.program, view.code, view.owner, row.kind);
            if (counted !== null) {
                const storageOfCounter = rowAt(locals, counted.counter.position);
                if (storageOfCounter.storage.captured || storageOfCounter.storage.escapes) {
                    counted = null;
                }
            }
        }
        appendRow(statements, new Statement(site, move(kind), exits.events(key), exits.entered(key), counted));
    }
    return move(statements);
}

export function publishBody(
    view: Observations,
    ready: ReadyTasks,
    suppliers: Suppliers,
    fields: TaskFields,
    storage: StorageUses,
): SelectedBody | SelectionIssue {
    const tree = view.code.body.structure();
    const id = view.selected.bodies.identity(view.number);
    const name = definition(view, id);
    if (!view.points.valid) {
        return new SelectionIssue(null, "Unmatched body operands at selection", name.site, null);
    }
    const unresolved = view.unresolved;
    if (unresolved !== null) {
        const origin = rowAt(tree.expressions, unresolved.position).site.origin;
        return new SelectionIssue(null, "Missing verified operand access", siteOf(view.program, origin), null);
    }
    const homes = entryHomes(view);
    if (homes === null) {
        return new SelectionIssue(null, "Invalid entry initialization of an owned input home", name.site, null);
    }
    const exits = new Departures(view, ready);
    if (!exits.complete()) {
        return exitIssue(view, name, exits);
    }
    const locals = view.bindings(storage, suppliers.kernels);
    const missing = missingSupply(view, homes);
    if (missing !== null) {
        return new SelectionIssue(
            null,
            "Missing supplier for cleanup binding",
            rowAt(locals, missing.position).site,
            null,
        );
    }
    const plan = bindPlan(exits, rowCount(locals));
    if (plan === null) {
        return new SelectionIssue(null, "Unresolved cleanup continuation in selected body", name.site, null);
    }
    const statements = publishStatements(exits, locals);
    if (is<SelectionIssue>(statements)) {
        return statements;
    }
    const narrowings = new Narrowings(view);
    let expressions = createList<Expression>();
    let known = zeros(rowCount(tree.expressions));
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const key = new ExpressionRef(tree.owner, i);
        const row = rowAt(tree.expressions, i);
        const site = siteOf(view.program, row.site.origin);
        const form: borrow<SourceExpression> = row.kind;
        if (
            (is<Conditional<Child>>(form) && !matchingArms(view, key, form.test, form.installs)) ||
            (is<ShortCircuit<Child>>(form) && !matchingArms(view, key, form.left, form.installs)) ||
            (is<Coalesce<Child>>(form) && !matchingArms(view, key, form.left, form.installs))
        ) {
            return new SelectionIssue(null, "Mismatched result installation on a choice arm", site, null);
        }
        const kind = expression(exits, known, key, suppliers, storage);
        if (is<SelectionIssue>(kind)) {
            return kind;
        }
        if (kind === null) {
            return new SelectionIssue(null, "Open expression or unresolved invocation in selected body", site, null);
        }
        let source = new ExpressionSite(
            site,
            view.expressionType(i, row.type),
            view.place(key),
            exits.entered(key),
            view.names.expression(view.points, key),
        );
        const choice = kernel(view, suppliers.kernels, key, kind);
        const layout = is<Device>(view.domain) ? suppliers.kernels.layout(view.selectedNumber, i) : null;
        if (source.reachable) {
            source.narrowing = narrowings.at(view, key);
            source.copied = view.copied(key);
        }
        appendRow(expressions, new Expression(move(source), move(choice), layout, move(kind), exits.events(key)));
    }
    const identity = new BodyIdentity(view.owner, id, view.domain, view.selectedNumber);
    const allOperations = view.code.body.operationCount();
    const execution = new Execution(
        form(view, exits.canSuspend),
        ref(view, tree.root),
        exits.canSuspend,
        exits.initial(),
        allOperations,
    );
    const loss = taskLoss(view, fields);
    const rows = new SelectedRows(move(statements), move(expressions), move(plan), move(locals), loss);
    const declared = signature(view, id, move(homes), storage);
    return new SelectedBody(identity, move(execution), move(name), move(declared), move(rows));
}
