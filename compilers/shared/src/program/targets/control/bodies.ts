import type { SymbolicLiteral } from "./events.js";
import type { DeclarationSite } from "./homes.js";
import type { CountedLoop } from "../selection/counting.js";
import { Suggestion } from "../selection/suggestions.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { appendNumber } from "../../../base/text/digits.js";
import { appendText, createText, finishText } from "../../../platform/unicode.js";
import type { DeviceSupplier } from "../selection/demand.js";
import type { LoanNeeds, StorageNeeds } from "../selection/storage.js";
import { Error, is, move } from "../../../platform/core.js";
import type { borrow, ImplicitlyCopyable, mut, owned, uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { PassingMode, TypeId } from "../../../types/rows/type-rows.js";
import type { ResultBindingId } from "../../../types/rows/origins.js";
import {
    BindingRef,
    type BodyStamp,
    ExpressionRef,
    type Occurrence,
    Point,
    samePoint,
    type ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import { Call, type ExpressionKind } from "../../../core/bodies/expressions.js";
import { Id } from "../../../base/identity/id.js";
import { Choose, type StatementKind } from "../../../core/bodies/statements.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { OpenOperation } from "../../../types/builtins/open-numbers.js";
import type {
    BodyId,
    ExternalId,
    InstanceId,
    InstanceKey,
    OverloadKey,
    RequirementKey,
} from "../../../core/storage/key.js";
import type { CallSignature } from "../../../core/storage/signature.js";
import type { MachineTarget } from "../../../core/operations/machine.js";
import type { SourceSite } from "../../rows/program.js";
import {
    ContinueHere,
    type Departure,
    type Event,
    Impossible,
    type ItemDelivery,
    type Location,
    Normal,
    type Outcome,
    Outcomes,
    Path,
    type Support,
    type Suspension,
    type Use,
} from "./events.js";
import { Arrive, type Cleanup, type End, type NativeGroup } from "./cleanup.js";
import type { CleanupPlan } from "./projection.js";

export class Host implements ImplicitlyCopyable {}

export class Device implements ImplicitlyCopyable {}

export type Domain = Host | Device;

export class Ordinary implements ImplicitlyCopyable {}

export class Task implements ImplicitlyCopyable {
    readonly prefix: StatementRef | Point | null;
    constructor(prefix: StatementRef | Point | null) {
        this.prefix = prefix;
    }
}

export class SequenceBody implements ImplicitlyCopyable {}

export class AsyncSequence implements ImplicitlyCopyable {}

export class ConstructorBody implements ImplicitlyCopyable {
    readonly receiver: BindingRef;
    constructor(receiver: BindingRef) {
        this.receiver = receiver;
    }
}

export type Form = Ordinary | Task | SequenceBody | AsyncSequence | ConstructorBody;

export class Definition {
    readonly site: SourceSite;
    readonly name: string | null;
    readonly owner: TypeId | null;
    readonly actuals: List<TypeId>;
    constructor(site: SourceSite, name: owned<string | null>, owner: TypeId | null, actuals: owned<List<TypeId>>) {
        this.site = site;
        this.name = name;
        this.owner = owner;
        this.actuals = move(actuals);
    }
}

export class Result implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly mode: PassingMode;
    readonly origins: ResultBindingId;
    readonly storedLoan: boolean;
    readonly interfaceLoan: boolean;
    readonly loanNode: uint32 | null;
    constructor(type: TypeId, mode: PassingMode, origins: ResultBindingId, loans: LoanNeeds | null) {
        this.type = type;
        this.mode = mode;
        this.origins = origins;
        this.storedLoan = loans !== null && loans.stored;
        this.interfaceLoan = loans !== null && loans.interfaceLoan;
        this.loanNode = loans === null ? null : loans.node;
    }
}

export class Executor implements ImplicitlyCopyable {}

export class Environment implements ImplicitlyCopyable {}

export class Implicit implements ImplicitlyCopyable {
    readonly purpose: Executor | Environment;
    readonly binding: BindingRef;
    constructor(purpose: Executor | Environment, binding: BindingRef) {
        this.purpose = purpose;
        this.binding = binding;
    }
}

export class ReturnConvention implements ImplicitlyCopyable {
    readonly result: Result;
    readonly fails: boolean;
    constructor(result: Result, fails: boolean) {
        this.result = result;
        this.fails = fails;
    }
}

export class InputHome implements ImplicitlyCopyable {
    readonly input: BindingRef;
    readonly home: BindingRef;
    constructor(input: BindingRef, home: BindingRef) {
        this.input = input;
        this.home = home;
    }
}

export class EntryInputs {
    readonly receiver: BindingRef | null;
    parameters: List<BindingRef>;
    homes: List<InputHome>;

    constructor(receiver: BindingRef | null, parameters: owned<List<BindingRef>>, homes: owned<List<InputHome>>) {
        this.receiver = receiver;
        this.parameters = move(parameters);
        this.homes = move(homes);
    }
}

export class Signature {
    readonly receiver: BindingRef | null;
    readonly parameters: List<BindingRef>;
    readonly homes: List<InputHome>;
    readonly captures: List<BindingRef>;
    readonly implicit: List<Implicit>;
    readonly result: Result;
    readonly fails: boolean;
    constructor(
        output: ReturnConvention,
        inputs: owned<EntryInputs>,
        captures: owned<List<BindingRef>>,
        implicit: owned<List<Implicit>>,
    ) {
        this.receiver = inputs.receiver;
        const emptyParameters = createList<BindingRef>();
        const emptyHomes = createList<InputHome>();
        this.parameters = move(inputs.parameters);
        inputs.parameters = move(emptyParameters);
        this.homes = move(inputs.homes);
        inputs.homes = move(emptyHomes);
        this.captures = move(captures);
        this.implicit = move(implicit);
        this.result = output.result;
        this.fails = output.fails;
    }
}

export class DispatchSlot {
    readonly position: uint32;
    readonly suppliers: List<BodyId | ExternalId>;
    readonly result: Result;

    constructor(position: uint32, suppliers: owned<List<BodyId | ExternalId>>, result: Result) {
        this.position = position;
        this.suppliers = move(suppliers);
        this.result = result;
    }
}

export class Callable implements ImplicitlyCopyable {
    readonly known: BodyId | ExternalId | null;
    readonly exclusive: boolean;
    readonly result: Result;

    constructor(known: BodyId | ExternalId | null, exclusive: boolean, result: Result) {
        this.known = known;
        this.exclusive = exclusive;
        this.result = result;
    }
}

export class Declared implements ImplicitlyCopyable {
    readonly key: InstanceKey | RequirementKey | OverloadKey;
    constructor(key: InstanceKey | RequirementKey | OverloadKey) {
        this.key = key;
    }
}

export type Target = BodyId | ExternalId | MachineTarget | DispatchSlot | Callable | Declared;

export function copyTarget(target: Target): Target {
    if (is<DispatchSlot>(target)) {
        let suppliers = createList<BodyId | ExternalId>();
        for (let i: uint32 = 0; i < rowCount(target.suppliers); i += 1) {
            appendRow(suppliers, rowAt(target.suppliers, i));
        }
        return new DispatchSlot(target.position, move(suppliers), target.result);
    }
    return target;
}

export class CallbackSupplier implements ImplicitlyCopyable {
    readonly invocation: uint32;
    readonly callExecutor: boolean;
    readonly endExecutor: boolean;
    readonly ownerExecutor: boolean;
    constructor(invocation: uint32, callExecutor: boolean, endExecutor: boolean, ownerExecutor: boolean) {
        this.ownerExecutor = ownerExecutor;
        this.invocation = invocation;
        this.callExecutor = callExecutor;
        this.endExecutor = endExecutor;
    }
}

export class CallEffects {
    scopedWorker: InstanceId | null;
    readonly fails: boolean;
    readonly requiresExecutor: boolean;
    readonly acknowledged: boolean;
    readonly retainsTask: boolean;
    suppliers: List<List<CallbackSupplier> | null>;
    constructor(
        fails: boolean,
        requiresExecutor: boolean,
        acknowledged: boolean,
        retainsTask: boolean,
        suppliers: owned<List<List<CallbackSupplier> | null>>,
    ) {
        this.scopedWorker = null;
        this.retainsTask = retainsTask;
        this.suppliers = move(suppliers);
        this.fails = fails;
        this.requiresExecutor = requiresExecutor;
        this.acknowledged = acknowledged;
    }
}

export class Invocation {
    readonly scopedWorker: InstanceId | null;
    readonly target: Target;
    readonly domain: Domain;
    readonly device: uint32 | null;
    readonly signature: CallSignature | TypeId;
    readonly fails: boolean;
    readonly requiresExecutor: boolean;
    readonly acknowledged: boolean;

    readonly retainsTask: boolean;
    readonly suppliers: List<List<CallbackSupplier> | null>;
    ownerExecutor(input: uint32): boolean {
        const set = rowAt(this.suppliers, input);
        if (set !== null) {
            for (let i: uint32 = 0; i < rowCount(set); i += 1) {
                if (rowAt(set, i).ownerExecutor) {
                    return true;
                }
            }
        }
        return false;
    }

    constructor(
        effects: owned<CallEffects>,
        target: owned<Target>,
        domain: Domain,
        signature: CallSignature | TypeId,
        device: uint32 | null,
    ) {
        this.target = move(target);
        this.domain = domain;
        this.device = device;
        this.signature = signature;
        this.fails = effects.fails;
        this.requiresExecutor = effects.requiresExecutor;
        this.acknowledged = effects.acknowledged;
        this.scopedWorker = effects.scopedWorker;
        this.retainsTask = effects.retainsTask;
        const emptySuppliers = createList<List<CallbackSupplier> | null>();
        this.suppliers = move(effects.suppliers);
        effects.suppliers = move(emptySuppliers);
    }
}

export class Statement {
    readonly counted: CountedLoop | null;
    readonly site: SourceSite;
    readonly kind: StatementKind<Use, Suspension, ItemDelivery>;
    readonly events: List<Event>;
    readonly reachable: boolean;

    constructor(
        site: SourceSite,
        kind: owned<StatementKind<Use, Suspension, ItemDelivery>>,
        events: owned<List<Event>>,
        reachable: boolean,
        counted: CountedLoop | null,
    ) {
        this.counted = counted;
        this.reachable = reachable;
        this.site = site;
        this.kind = move(kind);
        this.events = move(events);
    }
}

export class Forward implements ImplicitlyCopyable {
    readonly number: uint32;

    constructor(number: uint32) {
        this.number = number;
    }
}

export class Submissions {
    readonly launches: List<uint32 | null>;

    constructor(launches: owned<List<uint32 | null>>) {
        this.launches = move(launches);
    }
}

export class Narrowing implements ImplicitlyCopyable {
    readonly decision: Point;
    readonly taken: boolean;

    constructor(decision: Point, taken: boolean) {
        this.decision = decision;
        this.taken = taken;
    }
}

export class Calculation {
    readonly left: Use;
    readonly operation: OpenOperation;
    readonly right: Use | null;
    readonly compute: Point;
    constructor(left: owned<Use>, operation: OpenOperation, right: owned<Use | null>, compute: Point) {
        this.left = move(left);
        this.operation = operation;
        this.right = move(right);
        this.compute = compute;
    }
}

export type PublishedExpression = ExpressionKind<Use, Invocation, Suspension> | Calculation | SymbolicLiteral;

// The application that a call names directly.
export function instanceTarget(kind: PublishedExpression): InstanceId | null {
    if (!is<Call<Use, Invocation>>(kind)) {
        return null;
    }
    const target: borrow<Target> = kind.target.target;
    return is<Id<InstanceKey>>(target) ? target : null;
}

export class ExpressionSite {
    narrowing: Narrowing | null;
    copied: boolean;
    readonly site: SourceSite;
    readonly type: TypeId;
    place: Location | null;
    readonly reachable: boolean;

    readonly preferred: Suggestion;
    constructor(
        site: SourceSite,
        type: TypeId,
        place: owned<Location | null>,
        reachable: boolean,
        preferred: Suggestion,
    ) {
        this.preferred = preferred;
        this.narrowing = null;
        this.copied = false;
        this.reachable = reachable;
        this.site = site;
        this.type = type;
        this.place = move(place);
    }
}

export class Expression {
    readonly narrowing: Narrowing | null;
    readonly copied: boolean;
    readonly names: Suggestion;
    readonly site: SourceSite;
    readonly type: TypeId;
    readonly place: Location | null;
    readonly kind: PublishedExpression;
    readonly events: List<Event>;
    readonly reachable: boolean;
    readonly kernel: Forward | Submissions | null;
    readonly deviceLayout: uint32 | null;

    constructor(
        source: owned<ExpressionSite>,
        kernel: owned<Forward | Submissions | null>,
        deviceLayout: uint32 | null,
        kind: owned<PublishedExpression>,
        events: owned<List<Event>>,
    ) {
        this.site = source.site;
        this.type = source.type;
        this.reachable = source.reachable;
        this.narrowing = source.narrowing;
        this.copied = source.copied;
        this.names = source.preferred;
        this.place = move(source.place);
        source.place = null;
        this.kernel = move(kernel);
        this.deviceLayout = deviceLayout;
        this.kind = move(kind);
        this.events = move(events);
    }
}

export class Sharing implements ImplicitlyCopyable {
    readonly addressRequired: boolean;
    readonly sharedCell: boolean;
    readonly captured: boolean;
    readonly replacesInput: boolean;
    readonly storedLoan: boolean;
    readonly interfaceLoan: boolean;
    readonly loanNode: uint32 | null;
    constructor(
        addressRequired: boolean,
        captured: boolean,
        changedAfterCapture: boolean,
        replacesInput: boolean,
        loans: LoanNeeds | null,
    ) {
        this.replacesInput = replacesInput;
        this.storedLoan = loans !== null && loans.stored;
        this.interfaceLoan = loans !== null && loans.interfaceLoan;
        this.loanNode = loans === null ? null : loans.node;
        this.addressRequired = addressRequired;
        this.sharedCell = captured && changedAfterCapture;
        this.captured = captured;
    }
}

export class Occupancy implements ImplicitlyCopyable {
    readonly conditional: boolean;
    readonly partial: boolean;
    readonly movesOutOfCapture: boolean;

    constructor(conditional: boolean, partial: boolean, movesOutOfCapture: boolean) {
        this.conditional = conditional;
        this.partial = partial;
        this.movesOutOfCapture = movesOutOfCapture;
    }
}

export class Lifetime implements ImplicitlyCopyable {
    readonly occupancy: Occupancy;
    readonly suspended: boolean;
    readonly escapes: boolean;
    readonly directCallOnly: boolean;
    readonly readOnlyInput: boolean;
    constructor(
        occupancy: Occupancy,
        suspended: boolean,
        escapes: boolean,
        directCallOnly: boolean,
        readOnlyInput: boolean,
    ) {
        this.readOnlyInput = readOnlyInput;
        this.directCallOnly = directCallOnly;
        this.occupancy = occupancy;
        this.suspended = suspended;
        this.escapes = escapes;
    }
}

export class Storage {
    readonly addressRequired: boolean;
    readonly replacesInput: boolean;
    readonly storedLoan: boolean;
    readonly interfaceLoan: boolean;
    readonly loanNode: uint32 | null;
    readonly sharedCell: boolean;
    readonly captured: boolean;
    readonly conditional: boolean;
    readonly partial: boolean;
    readonly movesOutOfCapture: boolean;
    readonly suspended: boolean;
    readonly escapes: boolean;
    readonly directCallOnly: boolean;
    readonly readOnlyInput: boolean;
    readonly support: List<Support>;

    readonly list: StorageNeeds | null;
    readonly requiresBacking: boolean;

    constructor(
        sharing: Sharing,
        lifetime: Lifetime,
        support: owned<List<Support>>,
        list: StorageNeeds | null,
        requiresBacking: boolean,
    ) {
        this.list = list;
        this.requiresBacking = requiresBacking;
        this.addressRequired = sharing.addressRequired;
        this.replacesInput = sharing.replacesInput;
        this.storedLoan = sharing.storedLoan;
        this.interfaceLoan = sharing.interfaceLoan;
        this.loanNode = sharing.loanNode;
        this.sharedCell = sharing.sharedCell;
        this.captured = sharing.captured;
        this.conditional = lifetime.occupancy.conditional;
        this.partial = lifetime.occupancy.partial;
        this.movesOutOfCapture = lifetime.occupancy.movesOutOfCapture;
        this.suspended = lifetime.suspended;
        this.escapes = lifetime.escapes;
        this.directCallOnly = lifetime.directCallOnly;
        this.readOnlyInput = lifetime.readOnlyInput;
        this.support = move(support);
    }
}

export class Binding {
    readonly declared: TypeId | null;
    readonly lendInitial: boolean;
    readonly names: Suggestion;
    readonly site: SourceSite;
    readonly declaration: StatementRef | null;
    readonly temporary: boolean;
    readonly name: string | null;
    readonly type: TypeId;
    readonly scope: ScopeRef;
    readonly mode: PassingMode;
    readonly mutable: boolean;
    readonly storage: Storage;
    readonly supplier: DeviceSupplier | null;

    constructor(source: DeclarationSite, type: TypeId, mode: PassingMode, mutable: boolean, storage: owned<Storage>) {
        this.declared = source.declared;
        this.lendInitial = source.lendInitial;
        this.site = source.site;
        this.declaration = source.declaration;
        this.temporary = source.temporary;
        this.supplier = source.supplier;
        const name = source.name;
        this.name = is<string>(name) ? name : null;
        this.names = is<string>(name) ? new Suggestion(name, 2) : name;
        this.type = type;
        this.scope = source.scope;
        this.mode = mode;
        this.mutable = mutable;
        this.storage = move(storage);
    }
}

export class SelectedRows {
    statements: List<Statement>;
    expressions: List<Expression>;
    cleanup: CleanupPlan;
    bindings: List<Binding>;
    readonly taskLoss: TaskLoss | null;

    constructor(
        statements: owned<List<Statement>>,
        expressions: owned<List<Expression>>,
        cleanup: owned<CleanupPlan>,
        bindings: owned<List<Binding>>,
        taskLoss: TaskLoss | null,
    ) {
        this.statements = move(statements);
        this.expressions = move(expressions);
        this.cleanup = move(cleanup);
        this.bindings = move(bindings);
        this.taskLoss = taskLoss;
    }
}

export class BodyIdentity implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly id: BodyId;
    readonly domain: Domain;
    readonly number: uint32;

    constructor(owner: BodyStamp, id: BodyId, domain: Domain, number: uint32) {
        this.owner = owner;
        this.id = id;
        this.domain = domain;
        this.number = number;
    }
}

export class TaskLoss implements ImplicitlyCopyable {
    readonly site: SourceSite;
    readonly field: string | null;
    readonly related: SourceSite | null;
    constructor(site: SourceSite, field: owned<string | null>, related: SourceSite | null) {
        this.site = site;
        this.field = field;
        this.related = related;
    }
}

export class Execution {
    readonly form: Form;
    readonly root: StatementRef;
    readonly canSuspend: boolean;
    initial: Suspension | null;
    readonly cost: uint32;

    constructor(form: Form, root: StatementRef, canSuspend: boolean, initial: owned<Suspension | null>, cost: uint32) {
        this.form = form;
        this.root = root;
        this.canSuspend = canSuspend;
        this.initial = move(initial);
        this.cost = cost;
    }
}

export class SelectedBody {
    private readonly rows: SelectedRows;
    readonly owner: BodyStamp;
    readonly id: BodyId;
    readonly domain: Domain;
    readonly number: uint32;
    readonly definition: Definition;
    readonly form: Form;
    readonly signature: Signature;
    readonly root: StatementRef;
    readonly canSuspend: boolean;
    readonly initial: Suspension | null;
    readonly cost: uint32;

    readonly taskLoss: TaskLoss | null;
    readonly bindings: List<Binding>;
    constructor(
        identity: BodyIdentity,
        execution: owned<Execution>,
        definition: owned<Definition>,
        signature: owned<Signature>,
        rows: owned<SelectedRows>,
    ) {
        this.owner = identity.owner;
        this.id = identity.id;
        this.domain = identity.domain;
        this.number = identity.number;
        this.definition = move(definition);
        this.form = execution.form;
        this.signature = move(signature);
        this.root = execution.root;
        this.canSuspend = execution.canSuspend;
        this.initial = move(execution.initial);
        execution.initial = null;
        this.cost = execution.cost;
        this.taskLoss = rows.taskLoss;
        const emptyBindings = createList<Binding>();
        this.bindings = move(rows.bindings);
        rows.bindings = move(emptyBindings);
        this.rows = move(rows);
    }

    statement(id: StatementRef): borrow<Statement, this> {
        if (
            !is<StatementRef>(id) ||
            id.owner.serial !== this.owner.serial ||
            id.position >= rowCount(this.rows.statements)
        ) {
            throw new Error("Statement reference outside this selected body");
        }
        return rowAt(this.rows.statements, id.position);
    }

    expressionCount(): uint32 {
        return rowCount(this.rows.expressions);
    }

    expressionRef(position: uint32): ExpressionRef {
        if (position >= this.expressionCount()) {
            throw new Error("Expression position outside this selected body");
        }
        return new ExpressionRef(this.owner, position);
    }

    expression(id: ExpressionRef): borrow<Expression, this> {
        if (!is<ExpressionRef>(id) || id.owner.serial !== this.owner.serial || id.position >= this.expressionCount()) {
            throw new Error("Expression reference outside this selected body");
        }
        return rowAt(this.rows.expressions, id.position);
    }

    // The source of an event is that of the row it belongs to.
    site(point: Point): SourceSite {
        const node = point.node;
        return is<StatementRef>(node) ? this.statement(node).site : this.expression(node).site;
    }

    // Where the value of a use lies, if it lies anywhere.
    place(use: Use): borrow<Location | null, this> {
        return this.expression(use.expression).place;
    }

    binding(id: BindingRef): borrow<Binding, this> {
        if (!is<BindingRef>(id) || id.owner.serial !== this.owner.serial || id.position >= rowCount(this.bindings)) {
            throw new Error("Binding reference outside this selected body");
        }
        return rowAt(this.bindings, id.position);
    }

    endingUses(): List<End> {
        return this.rows.cleanup.endingUses();
    }

    plan(): borrow<Cleanup, this> {
        return this.rows.cleanup.plan();
    }

    cleanup(retained: List<BindingRef>, through: Uint32Vector | null): Cleanup {
        return this.rows.cleanup.project(retained, through);
    }

    emission(cleanup: Cleanup): Emission {
        return new Emission(this.owner, this.number, this.rows, cleanup);
    }
}

class Signal implements ImplicitlyCopyable {
    readonly bit: uint32;
    readonly name: string;

    constructor(bit: uint32, name: string) {
        this.bit = bit;
        this.name = name;
    }

    outcome(row: Outcomes): borrow<Outcome | null, row> {
        if (this.bit === signalCompleted.bit) {
            return row.completed;
        }
        if (this.bit === signalFailed.bit) {
            return row.failed;
        }
        if (this.bit === signalLeft.bit) {
            return row.left;
        }
        if (this.bit === signalYes.bit) {
            return row.yes;
        }
        if (this.bit === signalNo.bit) {
            return row.no;
        }
        if (this.bit === signalExhausted.bit) {
            return row.exhausted;
        }
        if (this.bit === signalClosed.bit) {
            return row.closed;
        }
        throw new Error("Replacement has an entry key instead of an outcome");
    }

    replacing(): boolean {
        return this.bit === signalReplacement.bit;
    }
}

export type { Signal };
export const signalCompleted = new Signal(1, "completed");
export const signalFailed = new Signal(2, "failed");
export const signalLeft = new Signal(4, "left");
export const signalYes = new Signal(8, "yes");
export const signalNo = new Signal(16, "no");
export const signalExhausted = new Signal(32, "exhausted");
export const signalClosed = new Signal(64, "closed");
export const signalReplacement = new Signal(128, "replacement");

class Disposition implements ImplicitlyCopyable {
    readonly shift: uint32;

    constructor(shift: uint32) {
        this.shift = shift;
    }
}

export type { Disposition };
export const writtenSignal = new Disposition(8);
export const nativeSignal = new Disposition(16);
export const impossibleSignal = new Disposition(24);

// Verification restricts completed to the next sibling or the enclosing
// block's structured successor. Even a work-free jump has its own left edge.
function sequential(event: Event, row: Outcomes, cleanup: Cleanup): boolean {
    const done: borrow<Outcome | null> = row.completed;
    if (is<ContinueHere>(done)) {
        return true;
    }
    if (
        !is<Path>(done) ||
        event.resumesWaiting ||
        done.fault !== null ||
        row.completesReceiver ||
        row.conditionalReceiver ||
        row.delivered !== null
    ) {
        return false;
    }
    const transfer: borrow<Departure> = done.transfer;
    return (
        is<Normal>(transfer.pending.reason) &&
        transfer.pending.payload === null &&
        is<Point>(transfer.arrival) &&
        rowCount(transfer.continuation) === 0 &&
        is<Arrive>(cleanup.first(transfer.entry))
    );
}

function supplied(event: Event, row: Outcomes, cleanup: Cleanup): uint32 {
    let bits: uint32 = 0;
    if (row.completed !== null) {
        bits = bits | signalCompleted.bit;
        if (sequential(event, row, cleanup)) {
            bits = bits | (signalCompleted.bit << nativeSignal.shift);
        }
    }
    bits = bits | (row.failed === null ? 0 : signalFailed.bit);
    bits = bits | (row.left === null ? 0 : signalLeft.bit);
    bits = bits | (row.yes === null ? 0 : signalYes.bit);
    bits = bits | (row.no === null ? 0 : signalNo.bit);
    bits = bits | (row.exhausted === null ? 0 : signalExhausted.bit);
    bits = bits | (row.closed === null ? 0 : signalClosed.bit);
    bits = bits | (row.replacement === null ? 0 : signalReplacement.bit);
    return bits;
}

function firstMissing(bits: uint32): string {
    if ((bits & signalCompleted.bit) !== 0) {
        return signalCompleted.name;
    }
    if ((bits & signalFailed.bit) !== 0) {
        return signalFailed.name;
    }
    if ((bits & signalLeft.bit) !== 0) {
        return signalLeft.name;
    }
    if ((bits & signalYes.bit) !== 0) {
        return signalYes.name;
    }
    if ((bits & signalNo.bit) !== 0) {
        return signalNo.name;
    }
    if ((bits & signalExhausted.bit) !== 0) {
        return signalExhausted.name;
    }
    if ((bits & signalClosed.bit) !== 0) {
        return signalClosed.name;
    }
    return signalReplacement.name;
}

// Dense prefix offsets avoid allocating a table for each node or event.
// The low byte is the selection. The other bytes record written, native
// and impossible outcomes, independently of reads and of each other.
export class Emission {
    private readonly owner: BodyStamp;
    private readonly number: uint32;
    private readonly expressions: uint32;
    private readonly nodes: Uint32Vector;
    private readonly phases: Uint32Vector;
    private masks: Uint32Vector;

    constructor(owner: BodyStamp, number: uint32, rows: SelectedRows, cleanup: Cleanup) {
        if (cleanup.owner.serial !== owner.serial) {
            throw new Error("Foreign emission cleanup");
        }
        this.owner = owner;
        this.number = number;
        const n = rowCount(rows.statements);
        this.expressions = n;
        let nodes = new Uint32Vector(0xffff_ffff);
        let phases = new Uint32Vector(0xffff_ffff);
        let masks = new Uint32Vector(0xffff_ffff);
        for (let i: uint32 = 0; i < n + rowCount(rows.expressions); i += 1) {
            nodes.append(phases.count());
            const events: borrow<List<Event>> =
                i < n ? rowAt(rows.statements, i).events : rowAt(rows.expressions, i - n).events;
            for (let j: uint32 = 0; j < rowCount(events); j += 1) {
                phases.append(masks.count());
                const event: borrow<Event> = rowAt(events, j);
                if (!event.reachable) {
                    continue;
                }
                const choices: borrow<Outcomes | List<Outcomes>> = event.outcomes;
                if (is<Outcomes>(choices)) {
                    masks.append(supplied(event, choices, cleanup));
                } else {
                    for (let k: uint32 = 0; k < rowCount(choices); k += 1) {
                        masks.append(supplied(event, rowAt(choices, k), cleanup));
                    }
                }
            }
        }
        nodes.append(phases.count());
        phases.append(masks.count());
        this.nodes = move(nodes);
        this.phases = move(phases);
        this.masks = move(masks);
    }

    private record(
        this: mut<Emission>,
        event: Event,
        phase: uint32,
        index: uint32,
        signal: Signal,
        how: Disposition,
    ): void {
        const first = this.phases.at(phase);
        if (index >= this.phases.at(phase + 1) - first) {
            throw new Error("Invalid emission row");
        }
        const bits = this.masks.at(first + index);
        if ((bits & signal.bit) === 0) {
            throw new Error("Absent emission signal");
        }
        const impossible = !signal.replacing() && is<Impossible>(signal.outcome(event.at(index)));
        if (impossible !== (how.shift === impossibleSignal.shift)) {
            throw new Error("Invalid disposition for selected outcome");
        }
        this.masks.replace(first + index, bits | (signal.bit << how.shift));
    }

    private nodeIndex(node: Occurrence): uint32 {
        if (is<StatementRef>(node)) {
            if (node.owner.serial === this.owner.serial && node.position < this.expressions) {
                return node.position;
            }
        } else if (
            node.owner.serial === this.owner.serial &&
            node.position < this.nodes.count() - 1 - this.expressions
        ) {
            return this.expressions + node.position;
        }
        throw new Error("Foreign emission event");
    }

    handle(this: mut<Emission>, event: Event, row: uint32 | NativeGroup, signal: Signal, how: Disposition): void {
        const point = event.point;
        const index = this.nodeIndex(point.node);
        const first = this.nodes.at(index);
        if (point.phase >= this.nodes.at(index + 1) - first) {
            throw new Error("Invalid emission phase");
        }
        if (!event.reachable) {
            throw new Error("Unreachable emission event");
        }
        const phase = first + point.phase;
        if (is<NativeGroup>(row)) {
            if (!samePoint(row.point, point) || rowCount(row.indices) === 0) {
                throw new Error("Foreign emission group");
            }
            for (let i: uint32 = 0; i < rowCount(row.indices); i += 1) {
                this.record(event, phase, rowAt(row.indices, i), signal, how);
            }
        } else {
            this.record(event, phase, row, signal, how);
        }
    }

    private labelSignal(
        this: mut<Emission>,
        cleanup: Cleanup,
        event: Event,
        index: uint32,
        signal: Signal,
        outcome: Outcome | null,
    ): void {
        if (outcome === null) {
            return;
        }
        if (
            is<Path>(outcome) &&
            (outcome.fault !== null ||
                !is<Point>(outcome.transfer.arrival) ||
                !is<Arrive>(cleanup.first(outcome.transfer.entry)))
        ) {
            throw new Error("Nonlocal transfer or cleanup in a constant switch key");
        }
        this.handle(event, index, signal, is<Impossible>(outcome) ? impossibleSignal : nativeSignal);
    }

    private labelEvent(this: mut<Emission>, cleanup: Cleanup, event: Event): void {
        if (!event.reachable) {
            return;
        }
        if (event.check !== null || event.giveTo !== null) {
            throw new Error("Check or delivery in a constant switch key");
        }
        const choices: borrow<Outcomes | List<Outcomes>> = event.outcomes;
        const count: uint32 = is<Outcomes>(choices) ? 1 : rowCount(choices);
        for (let i: uint32 = 0; i < count; i += 1) {
            const row = event.at(i);
            if (
                row.failed !== null ||
                row.left !== null ||
                row.exhausted !== null ||
                row.closed !== null ||
                row.replacement !== null ||
                row.completesReceiver ||
                row.conditionalReceiver ||
                row.delivered !== null
            ) {
                throw new Error("Unexpected effect in a constant switch key");
            }
            this.labelSignal(cleanup, event, i, signalCompleted, row.completed);
            this.labelSignal(cleanup, event, i, signalYes, row.yes);
            this.labelSignal(cleanup, event, i, signalNo, row.no);
        }
    }

    labels(this: mut<Emission>, body: SelectedBody, cleanup: Cleanup, id: StatementRef, index: uint32): void {
        if (body.owner.serial !== this.owner.serial || cleanup.owner.serial !== this.owner.serial) {
            throw new Error("Foreign switch label owner");
        }
        const statement = body.statement(id);
        if (!is<Choose<Use>>(statement.kind) || index >= rowCount(statement.kind.arms)) {
            throw new Error("Invalid switch arm");
        }
        const arm = rowAt(statement.kind.arms, index);
        const points: borrow<List<Point> | null> = arm.labelPoints;
        const constants: borrow<List<ConstantId> | null> = arm.constants;
        if (
            constants === null ||
            points === null ||
            rowCount(constants) === 0 ||
            rowCount(constants) !== rowCount(arm.keys)
        ) {
            throw new Error("Expected a constant switch arm");
        }
        for (let i: uint32 = 0; i < rowCount(points); i += 1) {
            const point = rowAt(points, i);
            const node = point.node;
            const events: borrow<List<Event>> = is<StatementRef>(node)
                ? body.statement(node).events
                : body.expression(node).events;
            this.labelEvent(cleanup, rowAt(events, point.phase));
        }
    }

    check(): void {
        for (let i: uint32 = 0; i < this.masks.count(); i += 1) {
            const bits = this.masks.at(i);
            const handled =
                (bits >> writtenSignal.shift) | (bits >> nativeSignal.shift) | (bits >> impossibleSignal.shift);
            const missing = bits & 255 & ~handled;
            if (missing === 0) {
                continue;
            }
            const phase = this.phases.last(i);
            const node = this.nodes.last(phase);
            let text = createText();
            appendText(text, "Unhandled ");
            appendText(text, firstMissing(missing));
            appendText(text, " in body ");
            appendNumber(text, this.number);
            appendText(text, node < this.expressions ? " statement " : " expression ");
            appendNumber(text, node < this.expressions ? node : node - this.expressions);
            appendText(text, " phase ");
            appendNumber(text, phase - this.nodes.at(node));
            appendText(text, " row ");
            appendNumber(text, i - this.phases.at(phase));
            throw new Error(finishText(text));
        }
    }
}
