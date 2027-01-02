import { omittedQuotes, omittedSelection, omittedView } from "../core/bodies/body.js";
import { IdList } from "../base/identity/list.js";
import { MemoryOrder, type OrderArgument } from "../types/builtins/orders.js";
import {
    Atomic,
    ListAction,
    MachineTarget,
    Resize,
    ReplaceValue,
    Init,
    Load,
    Store,
    Exchange,
    FetchAdd,
    CompareExchange,
    successOrder,
} from "../core/operations/machine.js";
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { EvaluationTarget, RequirementTarget, type Target, ValueTarget } from "../core/operations/call.js";
import {
    AbsentConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    ScalarConstant,
    TypeKeyConstant,
    StaticConstant,
    TextConstant,
} from "../core/storage/constant.js";
import {
    type BodyId,
    type ClosureId,
    ClosureKey,
    type DeliveryId,
    DeliveryKey,
    type ExternalId,
    ExternalKey,
    type InstanceId,
    InstanceKey,
    type ModuleConstantId,
    ModuleConstantKey,
} from "../core/storage/key.js";
import type { Operand, Taken } from "../core/storage/place.js";
import { Scalar } from "../types/domains/value.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, is, type mut, type uint32, type ImplicitlyCopyable } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Types } from "../types/formation/formation.js";
import { OpenNumber } from "../types/builtins/open-numbers.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";
import { Witnesses } from "./witnesses.js";
import type { Quotation, QuoteRef } from "../types/formation/quotations.js";

const ofOperand: uint32 = 0;
const ofModule: uint32 = 1;

export class ProjectedCall implements ImplicitlyCopyable {
    readonly target: InstanceId | ExternalId;
    readonly widen: TypeId | null;
    constructor(target: InstanceId | ExternalId, widen: TypeId | null) {
        this.target = target;
        this.widen = widen;
    }
}

// From the ids of a template to those of an instance. Calls and types may coalesce.
// `matches` and `safe` have the numbers of slots and operations, which every body counts from zero, so `begin` empties them.
// The keys of all other fields are ids of the whole template or of the program, and `begin` leaves them.
export class Relocation {
    private body: uint32;
    private sites: PairIndex;
    private projected: List<ProjectedCall>;
    private views: PairIndex;
    types: PairIndex;
    armImages: PairIndex | null;
    copies: PairIndex;
    targets: PairIndex;
    witnesses: Witnesses;
    externals: PairIndex;
    deliveries: PairIndex;
    matches: PairIndex;
    private answers: PairIndex;
    private safe: PairIndex;
    // The numbers that the evaluation gave: of operands, and of constants of the modules.
    private numbers: PairIndex;
    private bits: List<NumericBits>;
    // The numbers that the arrows get from the bodies around them, by the arrow and the position of the capture.
    private captures: PairIndex;
    // The arrow whose body is written now.
    private arrow: ClosureId | null;
    constants: PairIndex;
    closures: PairIndex;
    // The first row of the arrows that the call gives. Null for a function without an `ast` parameter.
    quotes: IdList<Quotation>;

    constructor() {
        this.body = 0;
        this.sites = new PairIndex();
        this.projected = createList<ProjectedCall>();
        this.views = new PairIndex();
        this.constants = new PairIndex();
        this.closures = new PairIndex();
        this.types = new PairIndex();
        this.armImages = null;
        this.copies = new PairIndex();
        this.targets = new PairIndex();
        this.witnesses = new Witnesses();
        this.externals = new PairIndex();
        this.deliveries = new PairIndex();
        this.matches = new PairIndex();
        this.answers = new PairIndex();
        this.safe = new PairIndex();
        this.numbers = new PairIndex();
        this.bits = createList<NumericBits>();
        this.captures = new PairIndex();
        this.arrow = null;
        this.quotes = new IdList<Quotation>();
    }

    omissions(): uint32 {
        let reasons: uint32 = 0;
        if (this.quotes.count() !== 0) {
            reasons = reasons | omittedQuotes;
        }
        if (this.views.count() !== 0) {
            reasons = reasons | omittedView;
        }
        if (this.sites.count() !== 0) {
            reasons = reasons | omittedSelection;
        }
        return reasons;
    }

    select(this: mut<Relocation>, body: uint32, position: uint32, call: ProjectedCall): void {
        if (this.sites.insert(body, position, rowCount(this.projected)) !== null) {
            throw new Error("Duplicate application at one call");
        }
        appendRow(this.projected, call);
    }
    selected(position: uint32): ProjectedCall | null {
        const index = this.sites.lookup(this.body, position);
        return index === null ? null : rowAt(this.projected, index);
    }
    prepare(this: mut<Relocation>, body: uint32, slot: uint32, type: TypeId): void {
        const earlier = this.views.insert(body, slot, type.position);
        if (earlier !== null && earlier !== type.position) {
            throw new Error("Conflicting types of a prepared input");
        }
    }
    view(slot: uint32): TypeId | null {
        const index = this.views.lookup(this.body, slot);
        return index === null ? null : new Id<TypeRow>(index);
    }

    prove(this: mut<Relocation>, position: uint32): void {
        this.safe.insert(position, 0, 0);
    }
    fails(position: uint32, possible: boolean): boolean {
        return possible && this.safe.lookup(position, 0) === null;
    }

    type(id: TypeId): TypeId {
        const result = this.types.lookup(id.position, 0);
        if (result === null) {
            throw new Error("Missing type projection");
        }
        return new Id<TypeRow>(result);
    }

    // From the position of the `ast` parameter to the row.
    quotation(id: QuoteRef): QuoteRef {
        return is<Id<Quotation>>(id) ? id : this.quotes.at(id.position);
    }

    begin(this: mut<Relocation>, arrow: ClosureId | null, body: uint32): void {
        this.body = body;
        this.arrow = arrow;
        this.matches = new PairIndex();
        this.safe = new PairIndex();
    }

    instance(id: InstanceId): InstanceId {
        const result = this.targets.lookup(id.position, 0);
        if (result === null) {
            throw new Error("Missing application projection");
        }
        return new Id<InstanceKey>(result);
    }

    external(id: ExternalId): ExternalId {
        const result = this.externals.lookup(id.position, 0);
        if (result === null) {
            throw new Error("Missing external operation");
        }
        return new Id<ExternalKey>(result);
    }

    // Null if the value has the interface as its type already.
    delivery(id: DeliveryId): DeliveryId | null {
        const result = this.deliveries.lookup(id.position, 0);
        return result === null ? null : new Id<DeliveryKey>(result);
    }

    // A declared function, with a body or without one.
    declared(id: InstanceId | ExternalId): InstanceId | ExternalId {
        return is<Id<InstanceKey>>(id) ? this.instance(id) : this.external(id);
    }

    supply(this: mut<Relocation>, target: EvaluationTarget, answer: ConstantId | ModuleConstantId): void {
        if (is<Id<ModuleConstantKey>>(answer)) {
            this.answers.insert(target.fragment.position, 1, answer.position);
        } else {
            this.answers.insert(target.fragment.position, 0, answer.position);
        }
    }

    // Whether the function of this `code` is there already.
    supplied(target: EvaluationTarget): boolean {
        return this.answers.lookup(target.fragment.position, 2) !== null;
    }

    // The function that `code` makes, and the constant with it.
    supplyMade(this: mut<Relocation>, target: EvaluationTarget, body: InstanceId, value: ConstantId): void {
        this.answers.insert(target.fragment.position, 2, body.position);
        this.supply(target, value);
    }

    // Null for `code` in a body that runs while the compiler runs.
    answer(target: EvaluationTarget): ConstantId | ModuleConstantId | null {
        const node = target.fragment.position;
        const known = this.answers.lookup(node, 0);
        if (known !== null) {
            return new Id<Constant>(known);
        }
        const pending = this.answers.lookup(node, 1);
        if (pending === null && target.made) {
            return null;
        }
        if (pending === null) {
            throw new Error("Missing result of a required expression");
        }
        return new Id<ModuleConstantKey>(pending);
    }

    private remember(this: mut<Relocation>, position: uint32, owner: uint32, bits: NumericBits): void {
        if (this.numbers.insert(position, owner, rowCount(this.bits)) === null) {
            appendRow(this.bits, bits);
        }
    }

    private remembered(position: uint32, owner: uint32): NumericBits | null {
        const row = this.numbers.lookup(position, owner);
        return row === null ? null : rowAt(this.bits, row);
    }

    answered(this: mut<Relocation>, target: EvaluationTarget, bits: NumericBits): void {
        this.remember(target.fragment.position, ofOperand, bits);
    }

    evaluated(this: mut<Relocation>, id: ModuleConstantId, bits: NumericBits): void {
        this.remember(id.position, ofModule, bits);
    }

    answerValue(target: EvaluationTarget): NumericBits | null {
        return this.remembered(target.fragment.position, ofOperand);
    }
    constantValue(id: ModuleConstantId): NumericBits | null {
        return this.remembered(id.position, ofModule);
    }

    captured(this: mut<Relocation>, arrow: ClosureId, position: uint32, bits: NumericBits): void {
        if (this.captures.insert(arrow.position, position, rowCount(this.bits)) === null) {
            appendRow(this.bits, bits);
        }
    }

    captureValue(position: uint32): NumericBits | null {
        const arrow = this.arrow;
        const row = arrow === null ? null : this.captures.lookup(arrow.position, position);
        return row === null ? null : rowAt(this.bits, row);
    }

    literal(id: ConstantId, type: TypeId): TypeId {
        const selected = this.constants.lookup(id.position, 1);
        return selected === null ? this.type(type) : new Id<TypeRow>(selected);
    }

    constant(id: ConstantId): ConstantId {
        const result = this.constants.lookup(id.position, 0);
        if (result === null) {
            throw new Error("Constant outside of the instance");
        }
        return new Id<Constant>(result);
    }

    private known(id: BodyId | ExternalId | EvaluationTarget): BodyId | ExternalId | EvaluationTarget {
        if (is<EvaluationTarget>(id)) {
            const made = this.answers.lookup(id.fragment.position, 2);
            return made === null ? id : new Id<InstanceKey>(made);
        }
        if (is<Id<ClosureKey>>(id)) {
            return this.closure(id);
        }
        return this.declared(id);
    }

    closure(id: ClosureId): ClosureId {
        const result = this.closures.lookup(id.position, 0);
        if (result === null) {
            throw new Error("Arrow outside of the instance");
        }
        return new Id<ClosureKey>(result);
    }

    taken(value: Taken): Taken {
        return is<Id<Constant>>(value) ? this.constant(value) : value;
    }
    operand(value: Operand): Operand {
        return is<Id<Constant>>(value) ? this.constant(value) : value;
    }

    // Resolve pending order terms through the template's ordinary type projection.
    projectOrder(types: Types, value: OrderArgument): MemoryOrder {
        if (is<MemoryOrder>(value)) {
            return value;
        }
        const constant = types.staticValue(this.type(value));
        if (is<string>(constant)) {
            throw new Error("Memory order is not an integer");
        }
        return new MemoryOrder(constant.bits.word3);
    }

    copy(type: TypeId, converting: boolean): InstanceId | null {
        const entry = this.copies.lookup(type.position, converting ? 1 : 0);
        if (entry === null) {
            throw new Error("Unresolved explicit copy");
        }
        return entry === 0 ? null : new Id<InstanceKey>(entry - 1);
    }

    target(types: Types, target: Target): Target {
        if (is<Id<InstanceKey> | Id<ExternalKey>>(target)) {
            return this.declared(target);
        }
        if (is<MachineTarget>(target)) {
            const op = target.operation;
            const type = this.type(target.type);
            if (is<ReplaceValue>(op)) {
                const view = op.view;
                return new MachineTarget(new ReplaceValue(view === null ? null : this.type(view)), type);
            }
            if (is<Atomic>(op)) {
                const action = op.action;
                if (is<Init>(action)) {
                    return new MachineTarget(op, type);
                }
                const order = this.projectOrder(types, successOrder(action));
                if (is<CompareExchange>(action)) {
                    const failure = this.projectOrder(types, action.failure);
                    return new MachineTarget(new Atomic(new CompareExchange(order, failure)), type);
                }
                if (is<Load>(action)) {
                    return new MachineTarget(new Atomic(new Load(order)), type);
                }
                if (is<Store>(action)) {
                    return new MachineTarget(new Atomic(new Store(order)), type);
                }
                if (is<Exchange>(action)) {
                    return new MachineTarget(new Atomic(new Exchange(order)), type);
                }
                return new MachineTarget(new Atomic(new FetchAdd(order)), type);
            }
            if (is<ListAction>(op)) {
                const action = op.action;
                if (is<Resize>(action)) {
                    const clone =
                        action.clone === null ? this.copy(types.argument(type, 0), false) : this.instance(action.clone);
                    return new MachineTarget(new ListAction(new Resize(clone)), type);
                }
            }
            return new MachineTarget(op, type);
        }
        if (is<ValueTarget>(target)) {
            const known = target.known;
            return new ValueTarget(this.taken(target.callee), known === null ? null : this.known(known), target.mode);
        }
        if (is<RequirementTarget>(target)) {
            throw new Error("A requirement needs its prepared operands");
        }
        if (is<EvaluationTarget>(target)) {
            throw new Error("Unresolved open call");
        }
        return target;
    }

    value(this: mut<Relocation>, types: Types, id: ConstantId, row: Constant): Constant {
        if (is<TypeKeyConstant>(row)) {
            const type = this.type(row.type);
            const subject = this.type(row.subject);
            if (types.open(subject)) {
                throw new Error("Unresolved type identity");
            }
            return new ScalarConstant(type, Scalar.typeKey(subject.position));
        }
        if (is<StaticConstant>(row)) {
            const term = this.type(row.term);
            const type = this.type(row.type);
            const domain = types.staticDomain(term);
            if (domain === null || !domain.same(type) || types.open(term)) {
                throw new Error("Unresolved static operand");
            }
            const value = types.staticValue(term);
            return is<string>(value) ? new TextConstant(type, value) : new ScalarConstant(type, value);
        }
        if (is<OpenNumber>(row)) {
            const type = this.type(row.type);
            const value = row.value(types.numericDomain(type));
            const source = types.existingPrimitive(value.kind);
            if (!source.same(type)) {
                this.constants.insert(id.position, 1, source.position);
            }
            return new ScalarConstant(source, value);
        }
        if (is<TextConstant>(row)) {
            return row;
        }
        if (is<ScalarConstant>(row)) {
            return new ScalarConstant(this.type(row.type), row.value);
        }
        if (is<AbsentConstant>(row)) {
            return new AbsentConstant(this.type(row.type));
        }
        if (is<CallableConstant>(row)) {
            return new CallableConstant(this.type(row.type), this.declared(row.target));
        }
        throw new Error("Aggregate constant requires an evaluation result");
    }
}
