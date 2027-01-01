import { Id } from "../../base/identity/id.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { arm, families } from "./families.js";
import type { Types } from "../../types/formation/formation.js";
import type { TemplateTypes, Body } from "../../core/bodies/body.js";
import { BindingRef, ExpressionRef, StatementRef } from "../../core/bodies/structure.js";
import {
    Call,
    type ExpressionKind,
    SharedField,
    ArmValue,
    TypeTest,
    Cast,
    Scalar,
    Negate,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Fill,
    Interpolate,
    FunctionValue,
    Start,
    Wait,
    AppendRange,
    type ArmInstalls,
    type ConstructionPart,
    Construct,
    Element,
    Field,
    Initializer,
    Literal,
    Projection,
    Read,
    ThroughLoan,
} from "../../core/bodies/expressions.js";
import {
    Atomic,
    ErrorAction,
    Interior,
    ListAction,
    MachineTarget,
    projection as machineProjection,
    ReplaceValue,
    Resize,
    ScalarUnit,
    SliceAction,
    Storage as MachineStorage,
} from "../../core/operations/machine.js";
import { NumericDomain } from "../../names/declarations/standard.js";
import type { CompareSubject } from "../../types/domains/operators.js";
import {
    type InstanceId,
    type InstanceKey,
    type ExternalKey,
    type ClosureKey,
    RequirementKey,
} from "../../core/storage/key.js";
import { is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import {
    kindAbsence,
    kindInterface,
    kindNominal,
    kindUnion,
    kindVariable,
    kindArray,
    kindRecord,
} from "../../types/domains/domains.js";
import { Application, ConstructorType, sameTypeId, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import {
    ConstructorBody,
    Host,
    Ordinary,
    type Target,
    type Binding,
    type Storage,
    type Definition,
    type Expression,
    type Invocation,
    type SelectedBody,
    type Signature,
    Callable,
    DispatchSlot,
} from "./control/bodies.js";
import { type Use, type Suspension, Outcomes, Path, type Outcome } from "./control/events.js";
import type { Selection } from "./control/select.js";
import { statement } from "./statements.js";
import { support, events, uses, operands, arithmetic } from "./equivalence.js";
import { location, EntryOrder } from "./control/cleanup.js";
import { binding, points } from "./control/correspondence.js";

function sameLoans(a: Storage, b: Storage): boolean {
    return a.storedLoan === b.storedLoan && a.interfaceLoan === b.interfaceLoan;
}

function sameResultLoans(a: Signature, b: Signature): boolean {
    return a.result.storedLoan === b.result.storedLoan && a.result.interfaceLoan === b.result.interfaceLoan;
}

// A retained requirement can select different implementations. Their
// corresponding formal positions must still have a single convention.
function witnessLoans(a: SelectedBody, b: SelectedBody): boolean {
    const x = a.signature.receiver;
    const y = b.signature.receiver;
    if (x === null || y === null) {
        if (x !== null || y !== null) {
            return false;
        }
    } else if (!sameLoans(a.binding(x).storage, b.binding(y).storage)) {
        return false;
    }
    if (
        !sameResultLoans(a.signature, b.signature) ||
        rowCount(a.signature.parameters) !== rowCount(b.signature.parameters)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.signature.parameters); i += 1) {
        const left = a.binding(rowAt(a.signature.parameters, i));
        const right = b.binding(rowAt(b.signature.parameters, i));
        if (!sameLoans(left.storage, right.storage)) {
            return false;
        }
    }
    return true;
}

function bindings(a: Binding, b: Binding, joinLoans: boolean): boolean {
    const x: borrow<Storage> = a.storage;
    const y: borrow<Storage> = b.storage;
    const l = x.list;
    const r = y.list;
    if (l === null || r === null) {
        if (l !== null || r !== null) {
            return false;
        }
    } else if (
        l.lengthChange !== r.lengthChange ||
        l.capacity !== r.capacity ||
        l.removal !== r.removal ||
        l.readProjection !== r.readProjection ||
        l.changeProjection !== r.changeProjection ||
        l.readInput !== r.readInput
    ) {
        return false;
    }
    return (
        sameTypeId(a.declared, b.declared) &&
        (joinLoans || sameLoans(x, y)) &&
        x.changedAfterCapture === y.changedAfterCapture &&
        x.movesOutOfCapture === y.movesOutOfCapture &&
        a.mode.same(b.mode) &&
        a.mutable === b.mutable &&
        a.scope.position === b.scope.position &&
        a.lendInitial === b.lendInitial &&
        a.supplier === null &&
        b.supplier === null &&
        x.addressRequired === y.addressRequired &&
        x.replacesInput === y.replacesInput &&
        x.sharedCell === y.sharedCell &&
        !x.captured &&
        !y.captured &&
        x.conditional === y.conditional &&
        x.partial === y.partial &&
        !x.suspended &&
        !y.suspended &&
        x.escapes === y.escapes &&
        x.directCallOnly === y.directCallOnly &&
        x.requiresBacking === y.requiresBacking &&
        support(x.support, y.support)
    );
}

function signature(a: Signature, b: Signature): boolean {
    const x = a.result;
    const y = b.result;
    if (
        a.fails !== b.fails ||
        !x.mode.same(y.mode) ||
        !x.origins.same(y.origins) ||
        rowCount(a.captures) !== 0 ||
        rowCount(b.captures) !== 0 ||
        rowCount(a.implicit) !== 0 ||
        rowCount(b.implicit) !== 0 ||
        rowCount(a.homes) !== rowCount(b.homes) ||
        rowCount(a.parameters) !== rowCount(b.parameters)
    ) {
        return false;
    }
    const l = a.receiver;
    const r = b.receiver;
    if (l === null ? r !== null : r === null || l.position !== r.position) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.parameters); i += 1) {
        if (rowAt(a.parameters, i).position !== rowAt(b.parameters, i).position) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(a.homes); i += 1) {
        const one = rowAt(a.homes, i);
        const two = rowAt(b.homes, i);
        if (one.input.position !== two.input.position || one.home.position !== two.home.position) {
            return false;
        }
    }
    return true;
}

function projection(a: Projection<Use>, b: Projection<Use>, left: TypeId, right: TypeId): boolean {
    if (!points(a.acquire, b.acquire) || !uses(a.base, b.base)) {
        return false;
    }
    const x: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = a.part;
    const y: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = b.part;
    if (is<Field>(x)) {
        return is<Field>(y) && x.position === y.position;
    }
    if (is<Element<Use>>(x)) {
        return is<Element<Use>>(y) && uses(x.selector, y.selector) && points(x.bounds, y.bounds);
    }
    if (is<ThroughLoan>(x)) {
        return is<ThroughLoan>(y);
    }
    if (is<ArmValue>(x)) {
        return is<ArmValue>(y) && x.type.same(left) && y.type.same(right);
    }
    if (
        !is<SharedField>(y) ||
        x.name !== y.name ||
        !x.type.same(y.type) ||
        rowCount(x.members) !== rowCount(y.members)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(x.members); i += 1) {
        const left = rowAt(x.members, i);
        const right = rowAt(y.members, i);
        if (
            !left.type.same(right.type) ||
            (left.field === null ? right.field !== null : right.field === null || left.field !== right.field)
        ) {
            return false;
        }
    }
    return true;
}

function initialized(a: Initializer<Use>, b: Initializer<Use>): boolean {
    return a.position === b.position && points(a.install, b.install) && uses(a.value, b.value);
}

function part(a: ConstructionPart<Use>, b: ConstructionPart<Use>): boolean {
    if (is<Initializer<Use>>(a)) {
        return is<Initializer<Use>>(b) && initialized(a, b);
    }
    if (is<AppendRange<Use>>(a)) {
        return (
            is<AppendRange<Use>>(b) &&
            a.whole === b.whole &&
            a.remaining === b.remaining &&
            uses(a.source, b.source) &&
            points(a.install, b.install)
        );
    }
    if (
        is<Initializer<Use>>(b) ||
        is<AppendRange<Use>>(b) ||
        !uses(a.source, b.source) ||
        !binding(a.binding, b.binding) ||
        rowCount(a.fields) !== rowCount(b.fields) ||
        rowCount(a.parts) !== rowCount(b.parts)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.fields); i += 1) {
        if (!initialized(rowAt(a.fields, i), rowAt(b.fields, i))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(a.parts); i += 1) {
        if (!binding(rowAt(a.parts, i), rowAt(b.parts, i))) {
            return false;
        }
    }
    return true;
}

function construct(a: Construct<Use>, b: Construct<Use>): boolean {
    if (
        a.receiver.position !== b.receiver.position ||
        !points(a.complete, b.complete) ||
        rowCount(a.parts) !== rowCount(b.parts)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.parts); i += 1) {
        if (!part(rowAt(a.parts, i), rowAt(b.parts, i))) {
            return false;
        }
    }
    return true;
}

function installs(a: ArmInstalls, b: ArmInstalls): boolean {
    return points(a.yes, b.yes) && points(a.no, b.no);
}

function subject(a: CompareSubject, b: CompareSubject): boolean {
    if (is<NumericDomain>(a)) {
        return is<NumericDomain>(b) && a.same(b);
    }
    return !is<NumericDomain>(b) && a.same(b);
}

function machine(a: MachineTarget, b: MachineTarget): boolean {
    const x = a.operation;
    const y = b.operation;
    // The selected list receiver determines the element. A hidden clone has
    // no open call row with which to reconstruct its type arguments.
    if (is<ListAction>(x)) {
        if (!is<ListAction>(y)) {
            return false;
        }
        const l = x.action;
        const r = y.action;
        return is<Resize>(l) ? is<Resize>(r) && l.clone === null && r.clone === null : l.same(r);
    }
    // An atomic operation selects its instruction by the closed type.
    if (is<Atomic>(x)) {
        return is<Atomic>(y) && a.type.same(b.type) && x.same(y);
    }
    // The type of another operation is its result or an operand, and the caller has compared those with the open types.
    if (is<MachineStorage>(x)) {
        return is<MachineStorage>(y) && x.action.same(y.action);
    }
    if (is<Interior>(x)) {
        return is<Interior>(y) && x.action.same(y.action);
    }
    if (is<SliceAction>(x)) {
        return is<SliceAction>(y) && x.action.same(y.action);
    }
    if (is<ScalarUnit>(x)) {
        return is<ScalarUnit>(y) && x.action.same(y.action);
    }
    if (is<ErrorAction>(x)) {
        return is<ErrorAction>(y) && x.action.same(y.action);
    }
    const replace: ReplaceValue = x;
    return is<ReplaceValue>(y) && sameTypeId(replace.view, y.view);
}

// Only a retained requirement can introduce a propagation path absent
// from the other application. The unprojected plan checks each of its entries.
function routes(order: mut<EntryOrder>, a: Expression, b: Expression): boolean {
    const x: borrow<ExpressionKind<Use, Invocation, Suspension>> = a.kind;
    const y: borrow<ExpressionKind<Use, Invocation, Suspension>> = b.kind;
    if (!is<Call<Use, Invocation>>(x) || !is<Call<Use, Invocation>>(y)) {
        return false;
    }
    if (x.target.fails === y.target.fails) {
        return true;
    }
    const left = rowAt(a.events, x.invoke.phase);
    const right = rowAt(b.events, y.invoke.phase);
    const u: borrow<Outcomes | List<Outcomes>> = left.outcomes;
    const v: borrow<Outcomes | List<Outcomes>> = right.outcomes;
    if (
        !left.reachable ||
        !right.reachable ||
        !points(left.point, x.invoke) ||
        !points(right.point, y.invoke) ||
        !is<Outcomes>(u) ||
        !is<Outcomes>(v)
    ) {
        return false;
    }
    const first: borrow<Outcome | null> = u.failed;
    const second: borrow<Outcome | null> = v.failed;
    return x.target.fails
        ? is<Path>(first) && second === null && order.omit(0, first.transfer)
        : is<Path>(second) && first === null && order.omit(1, second.transfer);
}

function observesSupplier(types: Types, invocation: Invocation, input: uint32): boolean {
    const target: borrow<Target> = invocation.target;
    return (
        !is<MachineTarget>(target) || machineProjection(target) !== null || target.storedInput(types, input) !== null
    );
}

function call(types: Types, a: Call<Use, Invocation>, b: Call<Use, Invocation>, requirement: boolean): boolean {
    if (
        !points(a.handoff, b.handoff) ||
        !points(a.invoke, b.invoke) ||
        !points(a.bounds, b.bounds) ||
        a.callee !== null ||
        b.callee !== null ||
        !uses(a.receiver, b.receiver) ||
        !operands(a.inputs, b.inputs)
    ) {
        return false;
    }
    const x: borrow<Invocation> = a.target;
    const y: borrow<Invocation> = b.target;
    if (
        !is<Host>(x.domain) ||
        !is<Host>(y.domain) ||
        x.device !== null ||
        y.device !== null ||
        x.scopedWorker !== null ||
        y.scopedWorker !== null ||
        x.retainsTask ||
        y.retainsTask ||
        (!requirement && x.fails !== y.fails) ||
        x.requiresExecutor !== y.requiresExecutor ||
        x.acknowledged !== y.acknowledged ||
        rowCount(x.suppliers) !== rowCount(y.suppliers)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(x.suppliers); i += 1) {
        const one = rowAt(x.suppliers, i);
        const two = rowAt(y.suppliers, i);
        if (one !== null && two !== null && rowCount(one) === 0 && rowCount(two) === 0) {
            continue;
        }
        if (observesSupplier(types, x, i) || observesSupplier(types, y, i)) {
            return false;
        }
    }
    return true;
}

export class DefinitionScope {
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Selection, selected>;
    readonly sources: Uint32Vector;
    readonly joinLoans: boolean;

    constructor(program: Program, selected: Selection, joinLoans: boolean) {
        this.program = program;
        this.selected = selected;
        this.sources = families(program, selected);
        this.joinLoans = joinLoans;
    }
}

// A native definition has type parameters, but none that stands for a type function such as `Box` or `Pair<_, A>`.
function typeFunction(types: Types, type: TypeId): boolean {
    return is<ConstructorType>(types.at(type).shape);
}

function separates(types: Types, a: TypeId, b: TypeId): boolean {
    return !a.same(b) && (typeFunction(types, a) || typeFunction(types, b));
}

export class Comparison {
    private readonly scope: borrow<DefinitionScope, scope>;
    private readonly layouts: borrow<Uint32Vector, layouts>;
    private readonly routines: borrow<Uint32Vector, routines>;

    constructor(scope: DefinitionScope, layouts: Uint32Vector, routines: Uint32Vector) {
        this.scope = scope;
        this.layouts = layouts;
        this.routines = routines;
    }

    private union(source: TypeId, a: TypeId, b: TypeId): boolean {
        const types: borrow<Types> = this.scope.program.types;
        const count = types.memberCount(source);
        if (count !== types.memberCount(a) || count !== types.memberCount(b)) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const item = types.member(source, i);
            const left = arm(types, a, item);
            const right = arm(types, b, item);
            if (left === null || right === null || !this.type(item, left, right)) {
                return false;
            }
        }
        return true;
    }

    // { key: K, value: V }: the names agree, because both are images of one source type.
    private record(source: TypeId, a: TypeId, b: TypeId): boolean {
        const program: borrow<Program> = this.scope.program;
        const types: borrow<Types> = program.types;
        const left = program.fieldsOf(a);
        const right = program.fieldsOf(b);
        if (left === null || right === null || left.count !== right.count) {
            return false;
        }
        for (let i: uint32 = 0; i < left.count; i += 1) {
            const l = program.at(left, i);
            const r = program.at(right, i);
            if (
                !program.field(l).content.same(program.field(r).content) ||
                this.scope.selected.independentField(l) !== this.scope.selected.independentField(r) ||
                !this.type(types.argument(source, i), types.argument(a, i), types.argument(b, i))
            ) {
                return false;
            }
        }
        return true;
    }

    // The source type owns the role of each argument. A closed id alone cannot
    // distinguish a fixed type from a parameter instantiated with that type.
    private type(source: TypeId | null, a: TypeId, b: TypeId): boolean {
        if (a.same(b)) {
            return true;
        }
        if (source === null) {
            return false;
        }
        const types: borrow<Types> = this.scope.program.types;
        if (is<Application>(types.at(source).shape)) {
            return false;
        }
        const kind = types.kind(source);
        if (kind.same(kindVariable)) {
            return !typeFunction(types, a) && !typeFunction(types, b);
        }
        if (!kind.same(types.kind(a)) || !kind.same(types.kind(b))) {
            return false;
        }
        if (kind.same(kindUnion)) {
            return this.layouts.at(a.position) === this.layouts.at(b.position) && this.union(source, a, b);
        }
        if (kind.same(kindNominal)) {
            if (
                this.layouts.at(a.position) !== this.layouts.at(b.position) ||
                !types.nominalOwner(source).same(types.nominalOwner(a))
            ) {
                return false;
            }
        } else if (kind.same(kindRecord)) {
            if (this.layouts.at(a.position) !== this.layouts.at(b.position)) {
                return false;
            }
        } else if (!kind.library()) {
            return false;
        }
        // No target has a type parameter for the number of elements.
        if (kind.same(kindArray) && !types.extent(a).same(types.extent(b))) {
            return false;
        }
        const count = types.argumentCount(source);
        if (types.argumentCount(a) !== count || types.argumentCount(b) !== count) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (!this.type(types.argument(source, i), types.argument(a, i), types.argument(b, i))) {
                return false;
            }
        }
        return true;
    }

    layout(first: TypeId, second: TypeId): boolean {
        const source = this.scope.sources.at(first.position);
        if (source !== 0) {
            if (this.scope.sources.at(second.position) !== source) {
                return false;
            }
            const types: borrow<Types> = this.scope.program.types;
            if (types.kind(first).same(kindRecord)) {
                return this.record(new Id<TypeRow>(source - 1), first, second);
            }
            const left = types.withoutAbsence(first);
            const right = types.withoutAbsence(second);
            // A platform may write the present alternatives as their own enum.
            if (
                left.same(first) !== right.same(second) ||
                (!left.same(first) && this.layouts.at(left.position) !== this.layouts.at(right.position))
            ) {
                return false;
            }
            return this.union(new Id<TypeRow>(source - 1), first, second);
        }
        const a = this.scope.program.classLayout(first);
        const b = this.scope.program.classLayout(second);
        if (
            a === null ||
            b === null ||
            a.fields.count !== b.fields.count ||
            a.form.reference !== b.form.reference ||
            a.form.compares !== b.form.compares ||
            a.form.external !== null ||
            b.form.external !== null ||
            a.form.category !== null ||
            b.form.category !== null ||
            a.form.device ||
            b.form.device ||
            a.form.runtime !== null ||
            b.form.runtime !== null ||
            a.requiresFinish ||
            b.requiresFinish
        ) {
            return false;
        }
        const types: borrow<Types> = this.scope.program.types;
        const count = types.argumentCount(first);
        if (count !== types.argumentCount(second)) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (separates(types, types.argument(first, i), types.argument(second, i))) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < a.fields.count; i += 1) {
            const l = this.scope.program.at(a.fields, i);
            const r = this.scope.program.at(b.fields, i);
            const x = this.scope.program.field(l);
            const y = this.scope.program.field(r);
            const open = x.declared;
            const other = y.declared;
            if (
                open === null ||
                other === null ||
                !open.same(other) ||
                !x.step.same(y.step) ||
                !x.content.same(y.content) ||
                x.frozen !== y.frozen ||
                x.restricted !== y.restricted ||
                this.scope.selected.independentField(l) !== this.scope.selected.independentField(r) ||
                !this.type(open, x.type, y.type)
            ) {
                return false;
            }
        }
        return true;
    }

    private invocation(open: InstanceKey | RequirementKey | null, a: Invocation, b: Invocation): boolean {
        const x: borrow<Target> = a.target;
        const y: borrow<Target> = b.target;
        if (is<MachineTarget>(x)) {
            return is<MachineTarget>(y) && machine(x, y);
        }
        // An external call keeps its native signature and adapters, so both need the same closed function.
        if (is<Id<ExternalKey>>(x)) {
            return is<Id<ExternalKey>>(y) && x.same(y);
        }
        // A closure needs its environment and indirect calls need their supplier set.
        if (is<Id<ClosureKey>>(x) || is<DispatchSlot>(x) || is<Callable>(x)) {
            return false;
        }
        const instance: InstanceId = x;
        if (open === null || !is<Id<InstanceKey>>(y)) {
            return false;
        }
        const l = this.scope.program.instance(instance).application;
        const r = this.scope.program.instance(y).application;
        if (is<RequirementKey>(open)) {
            // Both closed calls were proven witnesses of this same source
            // occurrence. Call effects, operations and the result type are
            // compared by the caller, independently of the witness names.
            if (!this.scope.joinLoans && !instance.same(y)) {
                if (
                    !this.scope.selected.facts.index.body(instance.position) ||
                    !this.scope.selected.facts.index.body(y.position)
                ) {
                    return false;
                }
                const first = this.scope.selected.body(instance.position, new Host());
                const second = this.scope.selected.body(y.position, new Host());
                if (!witnessLoans(first, second)) {
                    return false;
                }
            }
            const types: borrow<Types> = this.scope.program.types;
            return (
                types.kind(open.contract).same(kindInterface) &&
                types.kind(open.owner).same(kindVariable) &&
                l.owner !== null &&
                r.owner !== null &&
                l.actuals.count === r.actuals.count
            );
        }
        if (this.routines.at(instance.position) !== this.routines.at(y.position)) {
            return false;
        }
        const owner = open.owner;
        const one = l.owner;
        const two = r.owner;
        if (
            owner === null ? one !== null || two !== null : one === null || two === null || !this.type(owner, one, two)
        ) {
            return false;
        }
        if (open.actuals.count !== l.actuals.count || open.actuals.count !== r.actuals.count) {
            return false;
        }
        for (let i: uint32 = 0; i < open.actuals.count; i += 1) {
            if (
                !this.type(
                    this.scope.program.types.argument(open.actuals, i),
                    this.scope.program.at(l.actuals, i),
                    this.scope.program.at(r.actuals, i),
                )
            ) {
                return false;
            }
        }
        return true;
    }

    private test(open: TemplateTypes, x: TypeTest<Use>, y: TypeTest<Use>): boolean {
        if (!uses(x.value, y.value) || rowCount(x.types) !== rowCount(y.types)) {
            return false;
        }
        const source = open.expressions.at(x.value.expression.position);
        const types: borrow<Types> = this.scope.program.types;
        for (let j: uint32 = 0; j < rowCount(x.types); j += 1) {
            const left = rowAt(x.types, j);
            const right = rowAt(y.types, j);
            if (!types.open(source)) {
                if (!left.same(right)) {
                    return false;
                }
                continue;
            }
            const one = arm(types, source, left);
            const two = arm(types, source, right);
            if (
                one === null ||
                two === null ||
                !one.same(two) ||
                types.kind(one).same(kindVariable) ||
                !this.type(one, left, right)
            ) {
                return false;
            }
        }
        return rowCount(x.types) !== 0 || !types.open(source);
    }

    private cast(open: TemplateTypes, i: uint32, x: Cast<Use>, y: Cast<Use>): boolean {
        // A delivery has its own interface witness. There is no open witness row.
        if (x.delivery !== null || y.delivery !== null || !uses(x.value, y.value)) {
            return false;
        }
        const l = x.numeric;
        const r = y.numeric;
        const types: borrow<Types> = this.scope.program.types;
        const dest = open.expressions.at(i);
        if (types.open(dest) || !this.fixed(open, x.value)) {
            const operand = open.expressions.at(x.value.expression.position);
            const kind = types.kind(operand);
            if (
                l !== null ||
                r !== null ||
                !types.kind(dest).same(kindUnion) ||
                (!kind.same(kindAbsence) && !kind.same(kindNominal))
            ) {
                return false;
            }
            for (let j: uint32 = 0; j < types.memberCount(dest); j += 1) {
                if (types.member(dest, j).same(operand)) {
                    return true;
                }
            }
            return false;
        }
        return l === null
            ? r === null
            : r !== null && l.from.same(r.from) && l.to.same(r.to) && l.policy.same(r.policy);
    }

    private interpolation(open: TemplateTypes, x: Interpolate<Use>, y: Interpolate<Use>): boolean {
        if (!operands(x.parts, y.parts)) {
            return false;
        }
        for (let j: uint32 = 0; j < rowCount(x.parts); j += 1) {
            if (!this.fixed(open, rowAt(x.parts, j))) {
                return false;
            }
        }
        return true;
    }

    private optional(open: TemplateTypes, value: Use, other: Use): boolean {
        const types: borrow<Types> = this.scope.program.types;
        const source = open.expressions.at(value.expression.position);
        if (
            !types.kind(source).same(kindUnion) ||
            !types.kind(open.expressions.at(other.expression.position)).same(kindAbsence)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < types.memberCount(source); i += 1) {
            if (types.kind(types.member(source, i)).same(kindAbsence)) {
                return true;
            }
        }
        return false;
    }

    private relation(open: TemplateTypes, x: Compare<Use>, y: Compare<Use>): boolean {
        return (
            ((this.fixed(open, x.left) && this.fixed(open, x.right)) ||
                this.optional(open, x.left, x.right) ||
                this.optional(open, x.right, x.left)) &&
            subject(x.subject, y.subject) &&
            x.relation.same(y.relation) &&
            uses(x.left, y.left) &&
            uses(x.right, y.right)
        );
    }

    private scalar(open: TemplateTypes, x: Scalar<Use>, y: Scalar<Use>): boolean {
        return (
            this.fixed(open, x.left) &&
            this.fixed(open, x.right) &&
            uses(x.left, y.left) &&
            uses(x.right, y.right) &&
            arithmetic(x.operation, y.operation) &&
            points(x.compute, y.compute)
        );
    }

    private expression(open: TemplateTypes, i: uint32, a: Expression, b: Expression, order: EntryOrder): boolean {
        if (
            a.reachable !== b.reachable ||
            a.kernel !== null ||
            b.kernel !== null ||
            a.deviceLayout !== null ||
            b.deviceLayout !== null ||
            !this.type(open.expressions.at(i), a.type, b.type) ||
            !location(a.place, b.place) ||
            !events(a.events, b.events, null, null, order)
        ) {
            return false;
        }
        const proof = a.narrowing;
        const other = b.narrowing;
        if (
            proof === null
                ? other !== null
                : other === null || proof.taken !== other.taken || !points(proof.decision, other.decision)
        ) {
            return false;
        }
        const x: borrow<ExpressionKind<Use, Invocation, Suspension>> = a.kind;
        const y: borrow<ExpressionKind<Use, Invocation, Suspension>> = b.kind;
        if (is<Read>(x)) {
            if (!is<Read>(y) || !points(x.acquire, y.acquire)) {
                return false;
            }
            const l = x.root;
            const r = y.root;
            return is<BindingRef>(l) ? is<BindingRef>(r) && l.position === r.position : !is<BindingRef>(r) && l.same(r);
        }
        if (is<Projection<Use>>(x)) {
            return is<Projection<Use>>(y) && projection(x, y, a.type, b.type);
        }
        if (is<Call<Use, Invocation>>(x)) {
            return (
                is<Call<Use, Invocation>>(y) &&
                call(this.scope.program.types, x, y, is<RequirementKey>(rowAt(open.calls, i))) &&
                this.invocation(rowAt(open.calls, i), x.target, y.target)
            );
        }
        if (is<Construct<Use>>(x)) {
            return is<Construct<Use>>(y) && construct(x, y);
        }
        if (is<Fill>(x)) {
            return is<Fill>(y) && !this.scope.program.types.open(open.expressions.at(i));
        }
        if (is<TypeTest<Use>>(x)) {
            return is<TypeTest<Use>>(y) && this.test(open, x, y);
        }
        if (is<Cast<Use>>(x)) {
            return is<Cast<Use>>(y) && this.cast(open, i, x, y);
        }
        if (is<Scalar<Use>>(x)) {
            return is<Scalar<Use>>(y) && this.scalar(open, x, y);
        }
        if (is<Negate<Use>>(x)) {
            return is<Negate<Use>>(y) && uses(x.value, y.value);
        }
        if (is<Compare<Use>>(x)) {
            return is<Compare<Use>>(y) && this.relation(open, x, y);
        }
        if (is<Prefix<Use>>(x)) {
            return is<Prefix<Use>>(y) && operands(x.effects, y.effects) && uses(x.result, y.result);
        }
        if (is<Conditional<Use>>(x)) {
            return (
                is<Conditional<Use>>(y) &&
                uses(x.test, y.test) &&
                uses(x.yes, y.yes) &&
                uses(x.no, y.no) &&
                installs(x.installs, y.installs)
            );
        }
        if (is<ShortCircuit<Use>>(x)) {
            return (
                is<ShortCircuit<Use>>(y) &&
                x.decisive === y.decisive &&
                uses(x.left, y.left) &&
                uses(x.right, y.right) &&
                installs(x.installs, y.installs)
            );
        }
        if (is<Coalesce<Use>>(x)) {
            return (
                is<Coalesce<Use>>(y) &&
                uses(x.left, y.left) &&
                uses(x.fallback, y.fallback) &&
                points(x.acquire, y.acquire) &&
                installs(x.installs, y.installs)
            );
        }
        if (is<Interpolate<Use>>(x)) {
            return is<Interpolate<Use>>(y) && this.interpolation(open, x, y);
        }
        // Function values need open captures and call arguments. Tasks need
        // scheduler and frame correspondence including pending cleanup.
        if (is<FunctionValue<Use>>(x) || is<Start<Use>>(x) || is<Wait<Use, Suspension>>(x)) {
            return false;
        }
        const literal: Literal = x;
        return is<Literal>(y) && literal.constant.same(y.constant) && points(literal.install, y.install);
    }

    private fixed(open: TemplateTypes, value: Use | null): boolean {
        return value === null || !this.scope.program.types.open(open.expressions.at(value.expression.position));
    }

    private header(a: SelectedBody, b: SelectedBody): boolean {
        const l: borrow<Definition> = a.definition;
        const r: borrow<Definition> = b.definition;
        const x = l.owner;
        const y = r.owner;
        if (x === null ? y !== null : y === null || this.layouts.at(x.position) !== this.layouts.at(y.position)) {
            return false;
        }
        if (rowCount(l.actuals) !== rowCount(r.actuals)) {
            return false;
        }
        const u = a.form;
        const v = b.form;
        return (
            ((is<Ordinary>(u) && is<Ordinary>(v)) ||
                (is<ConstructorBody>(u) && is<ConstructorBody>(v) && u.receiver.position === v.receiver.position)) &&
            !a.canSuspend &&
            !b.canSuspend &&
            (this.scope.joinLoans || sameResultLoans(a.signature, b.signature)) &&
            signature(a.signature, b.signature)
        );
    }

    routine(first: InstanceId, second: InstanceId): boolean {
        const code: borrow<Body> = this.scope.program.instance(first).code.body;
        const other: borrow<Body> = this.scope.program.instance(second).code.body;
        const open: borrow<TemplateTypes | null> = code.rows.template;
        const original: borrow<TemplateTypes | null> = other.rows.template;
        if (open === null || original === null || open.owner.serial !== original.owner.serial) {
            return false;
        }
        const types: borrow<Types> = this.scope.program.types;
        const x = this.scope.program.instance(first).application.actuals;
        const y = this.scope.program.instance(second).application.actuals;
        for (let i: uint32 = 0; i < x.count; i += 1) {
            if (separates(types, this.scope.program.at(x, i), this.scope.program.at(y, i))) {
                return false;
            }
        }
        const a = this.scope.selected.body(first.position, new Host());
        const b = this.scope.selected.body(second.position, new Host());
        if (!this.header(a, b) || !this.type(open.result, a.signature.result.type, b.signature.result.type)) {
            return false;
        }
        if (code.inputs.count !== other.inputs.count) {
            return false;
        }
        for (let i: uint32 = 0; i < code.inputs.count; i += 1) {
            if (
                this.scope.selected.independentInput(a.number, i) !== this.scope.selected.independentInput(b.number, i)
            ) {
                return false;
            }
        }
        const tree = code.structure();
        const next = other.structure();
        const count = rowCount(tree.bindings);
        if (
            rowCount(next.bindings) !== count ||
            rowCount(a.bindings) !== rowCount(b.bindings) ||
            rowCount(tree.statements) !== rowCount(next.statements) ||
            rowCount(tree.expressions) !== rowCount(open.calls) ||
            rowCount(tree.expressions) !== rowCount(next.expressions)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(a.bindings); i += 1) {
            const x = rowAt(a.bindings, i);
            const y = rowAt(b.bindings, i);
            if (!bindings(x, y, this.scope.joinLoans) || !this.type(x.declared, x.type, y.type)) {
                return false;
            }
        }
        let order = new EntryOrder();
        for (let i: uint32 = 0; i < rowCount(open.calls); i += 1) {
            if (
                is<RequirementKey>(rowAt(open.calls, i)) &&
                !routes(order, a.expression(a.expressionRef(i)), b.expression(b.expressionRef(i)))
            ) {
                return false;
            }
        }
        if (!a.sameCleanup(b, order)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const x = a.statement(new StatementRef(a.owner, i));
            const y = b.statement(new StatementRef(b.owner, i));
            if (!statement(x, y, a.signature.result.type, b.signature.result.type, order)) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const x = a.expression(new ExpressionRef(a.owner, i));
            const y = b.expression(new ExpressionRef(b.owner, i));
            if (!this.expression(open, i, x, y, order)) {
                return false;
            }
        }
        return true;
    }
}
