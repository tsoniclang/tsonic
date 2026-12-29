import type { DeviceSupplier } from "../selection/demand.js";
import type { StorageNeeds } from "../selection/storage.js";
import { Error, is, move } from "../../../platform/core.js";
import type { borrow, ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import { createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { PassingMode, TypeId } from "../../../types/rows/type-rows.js";
import type { ResultBindingId } from "../../../types/rows/origins.js";
import {
    BindingRef,
    type BodyStamp,
    ExpressionRef,
    type ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import type { ExpressionKind } from "../../../core/bodies/expressions.js";
import type { StatementKind } from "../../../core/bodies/statements.js";
import type { BodyId, ExternalId } from "../../../core/storage/key.js";
import type { CallSignature } from "../../../core/storage/signature.js";
import type { MachineTarget } from "../../../core/operations/machine.js";
import type { SourceSite } from "../../rows/program.js";
import type { Event, ItemDelivery, Location, Support, Suspension, Use } from "./events.js";
import type { Cleanup } from "./cleanup.js";
import type { CleanupPlan } from "./projection.js";

export class Host implements ImplicitlyCopyable {}

export class Device implements ImplicitlyCopyable {}

export type Domain = Host | Device;

export class Ordinary implements ImplicitlyCopyable {}

export class Task implements ImplicitlyCopyable {}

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

    constructor(site: SourceSite, name: string | null, owner: TypeId | null, actuals: owned<List<TypeId>>) {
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

    constructor(type: TypeId, mode: PassingMode, origins: ResultBindingId) {
        this.type = type;
        this.mode = mode;
        this.origins = origins;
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

    constructor(position: uint32, suppliers: owned<List<BodyId | ExternalId>>) {
        this.position = position;
        this.suppliers = move(suppliers);
    }
}

export class Callable implements ImplicitlyCopyable {
    readonly known: BodyId | ExternalId | null;
    readonly exclusive: boolean;

    constructor(known: BodyId | ExternalId | null, exclusive: boolean) {
        this.known = known;
        this.exclusive = exclusive;
    }
}

export type Target = BodyId | ExternalId | MachineTarget | DispatchSlot | Callable;

export class CallbackSupplier implements ImplicitlyCopyable {
    readonly invocation: uint32;
    readonly callExecutor: boolean;
    readonly endExecutor: boolean;
    constructor(invocation: uint32, callExecutor: boolean, endExecutor: boolean) {
        this.invocation = invocation;
        this.callExecutor = callExecutor;
        this.endExecutor = endExecutor;
    }
}

export class CallEffects {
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
        this.retainsTask = retainsTask;
        this.suppliers = move(suppliers);
        this.fails = fails;
        this.requiresExecutor = requiresExecutor;
        this.acknowledged = acknowledged;
    }
}

export class Invocation {
    readonly target: Target;
    readonly domain: Domain;
    readonly device: uint32 | null;
    readonly signature: CallSignature | TypeId;
    readonly fails: boolean;
    readonly requiresExecutor: boolean;
    readonly acknowledged: boolean;

    readonly retainsTask: boolean;
    readonly suppliers: List<List<CallbackSupplier> | null>;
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
        this.retainsTask = effects.retainsTask;
        const emptySuppliers = createList<List<CallbackSupplier> | null>();
        this.suppliers = move(effects.suppliers);
        effects.suppliers = move(emptySuppliers);
    }
}

export class Statement {
    readonly site: SourceSite;
    readonly kind: StatementKind<Use, Suspension, ItemDelivery>;
    readonly events: List<Event>;
    readonly reachable: boolean;

    constructor(
        site: SourceSite,
        kind: owned<StatementKind<Use, Suspension, ItemDelivery>>,
        events: owned<List<Event>>,
        reachable: boolean,
    ) {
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

export class ExpressionSite {
    readonly site: SourceSite;
    readonly type: TypeId;
    place: Location | null;
    readonly reachable: boolean;

    constructor(site: SourceSite, type: TypeId, place: owned<Location | null>, reachable: boolean) {
        this.reachable = reachable;
        this.site = site;
        this.type = type;
        this.place = move(place);
    }
}

export class Expression {
    readonly site: SourceSite;
    readonly type: TypeId;
    readonly place: Location | null;
    readonly kind: ExpressionKind<Use, Invocation, Suspension>;
    readonly events: List<Event>;
    readonly reachable: boolean;
    readonly kernel: Forward | Submissions | null;

    constructor(
        source: owned<ExpressionSite>,
        kernel: owned<Forward | Submissions | null>,
        kind: owned<ExpressionKind<Use, Invocation, Suspension>>,
        events: owned<List<Event>>,
    ) {
        this.site = source.site;
        this.type = source.type;
        this.reachable = source.reachable;
        this.place = move(source.place);
        source.place = null;
        this.kernel = move(kernel);
        this.kind = move(kind);
        this.events = move(events);
    }
}

export class Sharing implements ImplicitlyCopyable {
    readonly addressRequired: boolean;
    readonly sharedCell: boolean;
    readonly captured: boolean;
    readonly changedAfterCapture: boolean;
    readonly replacesInput: boolean;
    readonly storedLoan: boolean;
    constructor(
        addressRequired: boolean,
        sharedCell: boolean,
        captured: boolean,
        changedAfterCapture: boolean,
        replacesInput: boolean,
        storedLoan: boolean,
    ) {
        this.replacesInput = replacesInput;
        this.storedLoan = storedLoan;
        this.addressRequired = addressRequired;
        this.sharedCell = sharedCell;
        this.captured = captured;
        this.changedAfterCapture = changedAfterCapture;
    }
}

export class Lifetime implements ImplicitlyCopyable {
    readonly conditional: boolean;
    readonly partial: boolean;
    readonly suspended: boolean;
    readonly escapes: boolean;
    readonly directCallOnly: boolean;
    constructor(conditional: boolean, partial: boolean, suspended: boolean, escapes: boolean, directCallOnly: boolean) {
        this.directCallOnly = directCallOnly;
        this.conditional = conditional;
        this.partial = partial;
        this.suspended = suspended;
        this.escapes = escapes;
    }
}

export class Storage {
    readonly addressRequired: boolean;
    readonly replacesInput: boolean;
    readonly storedLoan: boolean;
    readonly sharedCell: boolean;
    readonly captured: boolean;
    readonly changedAfterCapture: boolean;
    readonly conditional: boolean;
    readonly partial: boolean;
    readonly suspended: boolean;
    readonly escapes: boolean;
    readonly directCallOnly: boolean;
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
        this.sharedCell = sharing.sharedCell;
        this.captured = sharing.captured;
        this.changedAfterCapture = sharing.changedAfterCapture;
        this.conditional = lifetime.conditional;
        this.partial = lifetime.partial;
        this.suspended = lifetime.suspended;
        this.escapes = lifetime.escapes;
        this.directCallOnly = lifetime.directCallOnly;
        this.support = move(support);
    }
}

export class DeclarationSite implements ImplicitlyCopyable {
    readonly site: SourceSite;
    readonly declaration: StatementRef | null;
    readonly name: string | null;
    readonly scope: ScopeRef;
    readonly supplier: DeviceSupplier | null;

    constructor(
        site: SourceSite,
        declaration: StatementRef | null,
        name: string | null,
        scope: ScopeRef,
        supplier: DeviceSupplier | null,
    ) {
        this.supplier = supplier;
        this.site = site;
        this.declaration = declaration;
        this.name = name;
        this.scope = scope;
    }
}

export class Binding {
    readonly site: SourceSite;
    readonly declaration: StatementRef | null;
    readonly name: string | null;
    readonly type: TypeId;
    readonly scope: ScopeRef;
    readonly mode: PassingMode;
    readonly mutable: boolean;
    readonly storage: Storage;
    readonly supplier: DeviceSupplier | null;

    constructor(source: DeclarationSite, type: TypeId, mode: PassingMode, mutable: boolean, storage: owned<Storage>) {
        this.site = source.site;
        this.declaration = source.declaration;
        this.supplier = source.supplier;
        this.name = source.name;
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
    constructor(site: SourceSite, field: string | null, related: SourceSite | null) {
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

    expression(id: ExpressionRef): borrow<Expression, this> {
        if (
            !is<ExpressionRef>(id) ||
            id.owner.serial !== this.owner.serial ||
            id.position >= rowCount(this.rows.expressions)
        ) {
            throw new Error("Expression reference outside this selected body");
        }
        return rowAt(this.rows.expressions, id.position);
    }

    binding(id: BindingRef): borrow<Binding, this> {
        if (!is<BindingRef>(id) || id.owner.serial !== this.owner.serial || id.position >= rowCount(this.bindings)) {
            throw new Error("Binding reference outside this selected body");
        }
        return rowAt(this.bindings, id.position);
    }

    cleanup(retained: List<BindingRef>): Cleanup {
        return this.rows.cleanup.project(retained);
    }
}
