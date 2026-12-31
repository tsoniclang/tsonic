import { roleTransfer } from "../../core/storage/origin.js";
import { validAtomicCall, validCollection } from "./machine.js";
import {
    Atomic,
    storageAllocate,
    storageCapacity,
    interiorEnclose,
    interiorExclusive,
    storageFree,
    Interior,
    interiorOpen,
    projection,
    storagePut,
    storageRead,
    Storage as BlockOperation,
    storageTake,
    storageTransfer,
    scalarCode8,
    scalarCode16,
    ErrorAction,
    scalarFromCode,
    ListAction,
    machineFails,
    MachineTarget,
    errorMessage,
    errorNativeError,
    ReplaceValue,
    ScalarUnit,
    SliceAction,
    validMachineShape,
} from "../../core/operations/machine.js";
import { validDriverIds } from "../rows/driver.js";
import { zeroBits } from "../../types/domains/value.js";
import { contractConversion } from "../../types/relations/relations.js";
import {
    matchesCallable,
    validClosure,
    validConstant,
    validDeclarations,
    validOccurrences,
    validSignature,
} from "./references.js";
import { validPlaces } from "./bounds.js";
import { bodyOfTarget, type Call, ValueTarget, externalOfTarget, openTarget } from "../../core/operations/call.js";
import { fits } from "../../base/order/range.js";
import { ClosureBuild, Widen } from "../../core/operations/build.js";
import { suspends } from "../../core/bodies/walk.js";
import { Choose, Protect, Start, Yield } from "../../core/operations/control.js";
import type { OperationId } from "../../core/operations/operation.js";
import {
    kindChar,
    kindAbsence,
    kindArray,
    kindAsyncSequence,
    kindBoolean,
    kindError,
    kindNever,
    kindSequence,
    kindNominal,
    kindString,
    kindTask,
    kindUInt8,
    kindUInt16,
    kindUInt32,
    kindUnion,
    kindVoid,
    numeric,
} from "../../types/domains/domains.js";
import { zeroOf } from "../../evaluate/state/constants.js";
import type { Types } from "../../types/formation/formation.js";
import type { ConditionFacts } from "../../verify/places/conditions.js";
import { type Duty, dutyFinish, dutyNothing, dutyRelease } from "../../verify/state/evidence.js";
import { activeType, TypeContents } from "../types/type-contents.js";
import type { BodyForm } from "../../core/bodies/function.js";
import type { Body } from "../../core/bodies/body.js";
import {
    CaptureSlot,
    InputSlot,
    localSlot,
    resultSlot,
    type Slot,
    type SlotId,
    SlotUse,
} from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { ReplayDuties } from "../../verify/checks/occupancy.js";
import { Id } from "../../base/identity/id.js";
import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import {
    AbsentConstant,
    AggregateConstant,
    type Constant,
    type ConstantId,
    ScalarConstant,
    storedType,
    FilledConstant,
} from "../../core/storage/constant.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import { type InterfaceLayout, NoEnd, Storage } from "../../core/storage/layout.js";
import type { CallSignature } from "../../core/storage/signature.js";
import { type borrow, is, type uint32 } from "../../platform/core.js";
import { mutablePassing, ownedPassing, readPassing, sameTypeId, type TypeId } from "../../types/rows/type-rows.js";
import { type ClosedOperations, validateBody, validateDuties } from "../../verify/checks/coverage.js";
import type { Program, ProgramRows } from "../rows/program.js";

// Null denotes a malformed element. In a nullable array only the absent arm
// is zero. For numbers compare the bits, since negative zero must survive.
function zeroElement(program: Program, element: TypeId, id: ConstantId): boolean | null {
    const item = program.value(id);
    const type = storedType(item);
    const kind = program.types.kind(element);
    if (!type.same(element)) {
        return null;
    }
    if (kind.same(kindUnion)) {
        if (!is<AggregateConstant>(item)) {
            return null;
        }
        const arm = activeType(program, element, id);
        return arm === null ? null : program.types.kind(arm).same(kindAbsence);
    }
    if (kind.same(kindAbsence)) {
        return is<AbsentConstant>(item) ? true : null;
    }
    if (!kind.same(kindBoolean) && !kind.same(kindChar) && numeric(kind) === null) {
        return false;
    }
    if (!is<ScalarConstant>(item) || !item.value.kind.same(kind)) {
        return null;
    }
    return item.value.bits.same(zeroBits);
}

// Check the representation without visiting any unwritten element.
function validArray(program: Program, value: AggregateConstant | FilledConstant): boolean {
    const types: borrow<Types> = program.types;
    const constant: Constant = value;
    const type = storedType(constant);
    if (!types.kind(type).same(kindArray)) {
        return is<AggregateConstant>(value);
    }
    const element = types.argument(type, 0);
    const length = types.size(types.extent(type));
    if (length === null) {
        return false;
    }
    if (is<FilledConstant>(value)) {
        const count = value.changes.count;
        if (count > length || length - count <= count || zeroOf(types, element) === null) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const part = program.component(program.at(value.changes, i));
            if (part.position >= length) {
                return false;
            }
            const zero = zeroElement(program, element, part.value);
            if (zero === null || zero) {
                return false;
            }
        }
        return true;
    }
    if (value.components.count !== length) {
        return false;
    }
    let zeros: uint32 = 0;
    for (let i: uint32 = 0; i < length; i += 1) {
        const zero = zeroElement(program, element, program.at(value.components, i));
        if (zero === null) {
            return false;
        }
        if (zero) {
            zeros += 1;
        }
    }
    return zeros <= length - zeros;
}

// Follow value containment. Recursive type references and callable
// references contribute no edges, and sharing a component is legal.
export function validValueGraph(rows: ProgramRows): boolean {
    const n = rows.constants.count();
    let graph = new Graph(n);
    for (let i: uint32 = 0; i < n; i += 1) {
        const value = rows.constants.at(new Id<Constant>(i));
        if (is<AggregateConstant>(value)) {
            for (let j: uint32 = 0; j < value.components.count; j += 1) {
                const part = rows.pool.at(value.components, j);
                if (part.position >= n) {
                    return false;
                }
                graph.connect(i, part.position);
            }
        } else if (is<FilledConstant>(value)) {
            let last: uint32 = 0;
            for (let j: uint32 = 0; j < value.changes.count; j += 1) {
                const change = rows.changes.at(rows.pool.at(value.changes, j));
                if (change.value.position >= n || (j !== 0 && change.position <= last)) {
                    return false;
                }
                graph.connect(i, change.value.position);
                last = change.position;
            }
        }
    }
    const circles = new Circles(graph);
    for (let i: uint32 = 0; i < n; i += 1) {
        if (circles.of(i) !== null) {
            return false;
        }
    }
    return true;
}

// Input zero changes type from the interface to its implementing type.
function matchesInputs(
    rows: ProgramRows,
    seen: TypeId,
    concrete: TypeId,
    required: CallSignature,
    actual: CallSignature,
): boolean {
    if (!required.receiver || required.inputs.count === 0 || required.inputs.count !== actual.inputs.count) {
        return false;
    }
    if (!required.result.same(actual.result) || !required.content.same(actual.content)) {
        return false;
    }
    for (let i: uint32 = 0; i < required.inputs.count; i += 1) {
        const a = rows.pool.at(required.inputs, i);
        const b = rows.pool.at(actual.inputs, i);
        const need = rows.inputs.at(a);
        const got = rows.inputs.at(b);
        if (!need.content.same(got.content)) {
            return false;
        }
        if (i === 0) {
            if (!need.type.same(seen) || !got.type.same(concrete)) {
                return false;
            }
        } else if (!need.type.same(got.type)) {
            return false;
        }
    }
    return true;
}

export function matchesRequirement(
    rows: ProgramRows,
    seen: TypeId,
    concrete: TypeId,
    required: CallSignature,
    actual: CallSignature,
): boolean {
    return (
        actual.receiver &&
        required.origins.same(actual.origins) &&
        matchesInputs(rows, seen, concrete, required, actual)
    );
}

export function matchesImplementation(
    program: Program,
    layout: InterfaceLayout,
    concrete: TypeId,
    position: uint32,
    id: InstanceId,
): boolean {
    const rows: borrow<ProgramRows> = program.rows;
    const required = rows.requirements.at(rows.pool.at(layout.requirements, position)).signature;
    return matchesRequirement(rows, layout.type, concrete, required, program.instance(id).signature);
}

function validDelivery(program: Program, delivery: Delivery): boolean {
    const rows: borrow<ProgramRows> = program.rows;
    const layout: borrow<InterfaceLayout | null> = rows.interfaceLayout(delivery.seen);
    if (layout === null || layout.requirements.count !== delivery.functions.count) {
        return false;
    }
    const functions = delivery.functions;
    for (let i: uint32 = 0; i < functions.count; i += 1) {
        const id = rows.pool.at(functions, i);
        if (!matchesImplementation(program, layout, delivery.concrete, i, id)) {
            return false;
        }
    }
    return true;
}

function errorHome(program: Program, body: Body, id: SlotId): boolean {
    const home = body.slot(id);
    const role = home.role;
    return (
        is<SlotUse>(role) &&
        role.same(localSlot) &&
        home.content.owned() &&
        program.types.kind(home.type).same(kindError)
    );
}

// Check the proof against both storage types, independently of the publication pass.
export function matchesConversion(program: Program, code: Verified, id: OperationId, op: Widen): boolean {
    const key = code.facts.conversion.at(id);
    if (key === null || key.position >= code.facts.conversions.count()) {
        return false;
    }
    const row = code.conversion(id);
    if (!row.from.same(op.from) || !row.to.same(op.to) || row.access.mutable()) {
        return false;
    }
    const output = code.body.slot(op.result);
    if (!output.type.same(op.to) || !output.content.same(row.access)) {
        return false;
    }
    const value = op.value;
    if (is<Id<Slot>>(value)) {
        const input = code.body.slot(value);
        if (!input.type.same(op.from) || !input.content.same(row.access)) {
            return false;
        }
    } else {
        const input = storedType(program.value(value));
        if (!row.access.owned()) {
            return false;
        }
        if (!input.same(op.from)) {
            return false;
        }
    }
    const arms = row.possible;
    if (!fits(arms.first, arms.count, code.facts.pool.count()) || arms.count === 0) {
        return false;
    }
    // The only scalar view is an explicit transfer between a refinement
    // and its exact base. In particular two siblings cannot convert.
    const view =
        !op.from.same(op.to) &&
        row.access.owned() &&
        code.body.row(id).origin.role.same(roleTransfer) &&
        (program.types.representation(op.from).same(op.to) || program.types.representation(op.to).same(op.from));
    if (view || contractConversion(program.types, op.to, op.from)) {
        return arms.count === 1 && code.at(arms, 0).same(op.from) && !row.absent && sameTypeId(row.payload, op.from);
    }
    const end = program.types.memberCount(op.to);
    let j: uint32 = 0;
    let used: uint32 = 0;
    let absent = false;
    let payload: TypeId | null = null;
    for (let i: uint32 = 0; i < program.types.memberCount(op.from); i += 1) {
        const type = program.types.member(op.from, i);
        while (j < end && program.types.member(op.to, j).position < type.position) {
            j += 1;
        }
        if (j === end || !program.types.member(op.to, j).same(type)) {
            continue;
        }
        if (used >= arms.count || !code.at(arms, used).same(type)) {
            return false;
        }
        if (program.types.kind(type).same(kindAbsence)) {
            absent = true;
        } else {
            payload = type;
        }
        used += 1;
    }
    if (used !== arms.count || absent !== row.absent) {
        return false;
    }
    const sole = absent ? used === 2 : used === 1;
    return sameTypeId(row.payload, sole ? payload : null);
}

function validCarrier(program: Program, body: Body, op: Call, target: MachineTarget): boolean {
    const operation = target.operation;
    if (!is<BlockOperation | Interior>(operation)) {
        return false;
    }
    const storage = is<BlockOperation>(operation) ? operation.action : null;
    const cell = is<Interior>(operation) ? operation.action : null;
    const element = program.types.argument(target.type, 0);
    const making = (storage !== null && storageAllocate.same(storage)) || (cell !== null && interiorEnclose.same(cell));
    for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
        const input = body.taken(body.at(op.inputs, i));
        const carrier = (i === 0 && !making) || (i === 2 && storage !== null && storageTransfer.same(storage));
        const value =
            (i === 0 && cell !== null && interiorEnclose.same(cell)) ||
            (i === 2 && storage !== null && storagePut.same(storage));
        const consumes =
            !carrier || (storage !== null && storageFree.same(storage)) || (cell !== null && interiorOpen.same(cell));
        const changes =
            storage !== null
                ? !(storageRead.same(storage) || storageCapacity.same(storage))
                : cell !== null && interiorExclusive.same(cell);
        const mode = consumes ? ownedPassing : changes ? mutablePassing : readPassing;
        if (is<Id<Slot>>(input) ? !body.slot(input).content.same(mode) : !mode.owned()) {
            return false;
        }
        const type = is<Id<Slot>>(input) ? body.slot(input).type : storedType(program.value(input));
        if (
            carrier ? !type.same(target.type) : value ? !type.same(element) : !program.types.kind(type).same(kindUInt32)
        ) {
            return false;
        }
    }
    const result = op.result;
    const loan = projection(target);
    if (
        !making &&
        loan === null &&
        !((storage !== null && storageCapacity.same(storage)) || (storage !== null && storageTake.same(storage))) &&
        !(cell !== null && interiorOpen.same(cell))
    ) {
        return result === null;
    }
    if (result === null || !body.slot(result).content.same(loan ?? ownedPassing)) {
        return false;
    }
    const type = body.slot(result).type;
    if (storage !== null && storageCapacity.same(storage)) {
        return program.types.kind(type).same(kindUInt32);
    }
    return type.same(making ? target.type : element);
}

function validMachineCall(program: Program, body: Body, op: Call, target: MachineTarget): boolean {
    const types: borrow<Types> = program.types;
    const type = target.type;
    if (type.position >= types.count() || types.open(type) || types.patterned(type)) {
        return false;
    }
    if (!validMachineShape(target, types.carrier(type), op.inputs.count)) {
        return false;
    }
    const action = target.operation;
    if (is<Atomic>(action)) {
        return validAtomicCall(program, body, op, target, action);
    }
    if (is<ListAction | SliceAction>(action)) {
        return validCollection(program, body, op, target);
    }
    if (is<BlockOperation | Interior>(action)) {
        return validCarrier(program, body, op, target);
    }
    if (is<ReplaceValue>(action)) {
        const destination = body.taken(body.at(op.inputs, 0));
        const slot = op.result;
        if (
            !is<Id<Slot>>(destination) ||
            !body.slot(destination).content.mutable() ||
            !body.slot(destination).type.same(type)
        ) {
            return false;
        }
        return slot !== null && body.slot(slot).type.same(type) && body.slot(slot).content.owned();
    }
    if (!is<ScalarUnit | ErrorAction>(action)) {
        return true;
    }
    const result = op.result;
    if (result === null || !body.slot(result).content.owned()) {
        return false;
    }
    const output = body.slot(result).type;
    const input = body.taken(body.at(op.inputs, 0));
    const actual = is<Id<Slot>>(input) ? body.slot(input).type : storedType(program.value(input));
    const owned = !is<Id<Slot>>(input) || body.slot(input).content.owned();
    if (is<ErrorAction>(action)) {
        if (errorMessage.same(action.action)) {
            return (
                types.kind(type).same(kindError) &&
                types.kind(output).same(kindString) &&
                is<Id<Slot>>(input) &&
                body.slot(input).content.same(readPassing) &&
                body.slot(input).type.same(type)
            );
        }
        if (!owned || !output.same(type) || !types.kind(type).same(kindError)) {
            return false;
        }
        if (errorNativeError.same(action.action)) {
            return types.kind(actual).same(kindNominal);
        }
        return types.kind(actual).same(kindString);
    }
    if (!actual.same(type)) {
        return false;
    }
    const unit = action.action;
    if (scalarFromCode.same(unit)) {
        return owned && types.kind(type).same(kindUInt32) && types.kind(output).same(kindChar);
    }
    const kind = scalarCode8.same(unit) ? kindUInt8 : scalarCode16.same(unit) ? kindUInt16 : kindUInt32;
    return types.kind(type).same(kindChar) && types.kind(output).same(kind);
}

class ClosedConditions implements ConditionFacts, ClosedOperations {
    readonly program: borrow<Program, program>;
    readonly contents: borrow<TypeContents, contents>;
    readonly code: borrow<Verified, code>;
    readonly form: BodyForm;
    private readonly owner: InstanceId;
    constructor(program: Program, contents: TypeContents, code: Verified, form: BodyForm, owner: InstanceId) {
        this.owner = owner;
        this.form = form;
        this.program = program;
        this.contents = contents;
        this.code = code;
    }
    values(): uint32 {
        return this.program.values();
    }
    matches(id: OperationId): boolean {
        const body: borrow<Body> = this.code.body;
        const row = body.row(id);
        if (!this.program.validOrigin(row.origin)) {
            return false;
        }
        const op = row.operation;
        if (suspends(op)) {
            if (is<Start | Yield>(op) ? !this.form.yields : !this.form.waits) {
                return false;
            }
            const live = this.code.live(id);
            for (let i: uint32 = 0; i < live.count; i += 1) {
                if (this.code.livePlace(this.code.at(live, i)).place.position >= body.placeCount()) {
                    return false;
                }
            }
        }
        if (is<Widen>(op)) {
            return matchesConversion(this.program, this.code, id, op);
        }
        if (this.code.facts.conversion.at(id) !== null) {
            return false;
        }
        if (is<ClosureBuild>(op)) {
            return validClosure(this.program, this.owner, body, op);
        }
        if (is<Choose>(op)) {
            const test = op.test;
            if (is<Id<Constant>>(test)) {
                return this.truth(test) !== null;
            }
            return this.program.types.kind(body.place(test).type).same(kindBoolean);
        }
        if (is<Protect>(op)) {
            const end = op.finalizer;
            return end === null || errorHome(this.program, body, end.pending);
        }
        return !is<Call>(op) || this.call(id, op);
    }
    private call(id: OperationId, op: Call): boolean {
        const program: borrow<Program> = this.program;
        const body: borrow<Body> = this.code.body;
        const target = op.target;
        if (openTarget(target) !== null) {
            return false;
        }
        if (is<MachineTarget>(target)) {
            if (this.code.reached(id) && machineFails(target.operation, op.inputs.count) && !this.code.fails(id)) {
                return false;
            }
            return validMachineCall(program, body, op, target);
        }
        const external = externalOfTarget(op.target);
        const direct = bodyOfTarget(op.target);
        let signature: CallSignature;
        if (external !== null) {
            if (external.position >= program.externals()) {
                return false;
            }
            const target = program.external(external);
            if (this.code.reached(id) && target.rules.effects.mayFail && !this.code.fails(id)) {
                return false;
            }
            signature = target.signature;
        } else if (direct === null) {
            return true;
        } else if (is<Id<InstanceKey>>(direct)) {
            if (direct.position >= program.instances()) {
                return false;
            }
            signature = program.instance(direct).signature;
        } else {
            if (direct.position >= program.closures()) {
                return false;
            }
            signature = program.closure(direct).signature;
        }
        if (is<ValueTarget>(target)) {
            const callee = target.callee;
            const type = is<Id<Slot>>(callee) ? body.slot(callee).type : storedType(program.value(callee));
            if (!matchesCallable(program, type, signature)) {
                return false;
            }
        }
        const result = op.result;
        const kind = program.types.kind(signature.result);
        if (result === null) {
            if (!kind.same(kindVoid) && !kind.same(kindNever)) {
                return false;
            }
        } else {
            const output = body.slot(result);
            if (!output.type.same(signature.result) || !output.content.same(signature.content)) {
                return false;
            }
        }
        if (op.inputs.count !== signature.inputs.count) {
            return false;
        }
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            const input = program.input(program.at(signature.inputs, i));
            const value = body.taken(body.at(op.inputs, i));
            if (is<Id<Slot>>(value)) {
                const actual = body.slot(value);
                if (!actual.type.same(input.type)) {
                    return false;
                }
                if (input.content.owned() && !actual.content.owned()) {
                    return false;
                }
                if (input.content.mutable() && !actual.content.mutable()) {
                    return false;
                }
            } else {
                const actual = storedType(program.value(value));
                if (input.content.mutable()) {
                    return false;
                }
                if (!actual.same(input.type)) {
                    return false;
                }
            }
        }
        return true;
    }
    completes(id: OperationId): boolean {
        return this.code.completes(id);
    }
    truth(id: ConstantId): boolean | null {
        const row = this.program.value(id);
        return is<ScalarConstant>(row) ? row.value.booleanValue() : null;
    }
    duty(type: TypeId): Duty {
        if (this.contents.finish(type)) {
            return dutyFinish;
        }
        return is<NoEnd>(this.program.cleanup(type)) ? dutyNothing : dutyRelease;
    }
    armCount(type: TypeId): uint32 {
        return this.program.types.kind(type).same(kindUnion) ? this.program.types.alternativeCount(type) : 0;
    }
    arm(type: TypeId, position: uint32): TypeId {
        return this.program.types.alternative(type, position);
    }
    narrows(type: TypeId): boolean {
        const count = this.armCount(type);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.duty(this.arm(type, i)).same(dutyNothing)) {
                return true;
            }
        }
        return false;
    }
}

function validResult(program: Program, body: Body, form: BodyForm, signature: CallSignature): boolean {
    const receiver = form.receiver;
    if (receiver !== null) {
        const slot = body.slot(receiver);
        const role = slot.role;
        if (!is<SlotUse>(role) || !role.same(resultSlot) || !slot.content.owned() || !slot.scope.same(body.rootScope)) {
            return false;
        }
        if (!slot.type.same(signature.result) || signature.receiver) {
            return false;
        }
    }
    const result = body.result;
    const kind = program.types.kind(signature.result);
    if (form.yields) {
        return kind.same(form.waits ? kindAsyncSequence : kindSequence) && result === null;
    }
    if (form.waits && !kind.same(kindTask)) {
        return false;
    }
    const given = form.waits ? program.types.argument(signature.result, 0) : signature.result;
    const inner = program.types.kind(given);
    if (inner.same(kindVoid) || inner.same(kindNever)) {
        return result === null;
    }
    return result !== null && result.type.same(given) && result.content.same(signature.content);
}

function validSlot(program: Program, body: Body, signature: CallSignature, id: SlotId): boolean {
    const slot = body.slot(id);
    const role = slot.role;
    const name = slot.name;
    if (name !== null && !program.validOrigin(name.origin)) {
        return false;
    }
    if (slot.type.position >= program.types.count()) {
        return false;
    }
    body.rows.scopes.at(slot.scope);
    if (is<InputSlot>(role)) {
        if (
            role.position >= body.inputs.count ||
            !slot.scope.same(body.rootScope) ||
            !body.at(body.inputs, role.position).same(id)
        ) {
            return false;
        }
        const input = program.input(program.at(signature.inputs, role.position));
        return slot.type.same(input.type) && slot.content.same(input.content);
    }
    if (is<CaptureSlot>(role)) {
        return (
            role.position < body.captures.count &&
            slot.scope.same(body.rootScope) &&
            body.at(body.captures, role.position).same(id)
        );
    }
    return true;
}

function validOwners(closed: ClosedConditions, signature: CallSignature, consuming: boolean): boolean {
    const program: borrow<Program> = closed.program;
    const code: borrow<Verified> = closed.code;
    const form = closed.form;
    const body: borrow<Body> = code.body;
    if (!validSignature(program, signature) || body.inputs.count !== signature.inputs.count) {
        return false;
    }
    if (!validResult(program, body, form, signature)) {
        return false;
    }
    const error = body.error;
    if (error !== null && (!body.slot(error).scope.same(body.rootScope) || !errorHome(program, body, error))) {
        return false;
    }
    if (!validateBody(code, closed) || !validPlaces(program, body) || !validOccurrences(program, code)) {
        return false;
    }
    const receiver = form.receiver;
    const fields = receiver === null ? null : program.fieldsOf(code.body.slot(receiver).type);
    let duties = new ReplayDuties(code, form, fields === null ? 0 : fields.count);
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            const own = field.content.owned() && !is<NoEnd>(program.cleanup(field.type));
            duties.field(i, own);
        }
    }
    let narrow = false;
    let inputs: uint32 = 0;
    let captures: uint32 = 0;
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const id = new Id<Slot>(i);
        const slot = code.body.slot(id);
        if (!validSlot(program, body, signature, id)) {
            return false;
        }
        if (is<InputSlot>(slot.role)) {
            inputs += 1;
        }
        if (is<CaptureSlot>(slot.role)) {
            captures += 1;
        }
        if (!slot.content.same(ownedPassing)) {
            continue;
        }
        const cleanup = program.cleanup(slot.type);
        if (is<NoEnd>(cleanup)) {
            continue;
        }
        duties.owner(id, is<Storage>(cleanup), consuming);
        if (!narrow && closed.narrows(slot.type)) {
            narrow = true;
        }
    }
    if (inputs !== body.inputs.count || captures !== body.captures.count) {
        return false;
    }
    return validateDuties(code, duties, closed, narrow);
}

function validDriver(program: Program): boolean {
    if (!validDriverIds(program.driverRoots, program.instances(), program.externals(), program.types.count())) {
        return false;
    }
    const executor = program.driverRoots.executor;
    if (executor !== null) {
        if (
            program.types.open(executor) ||
            program.types.at(executor).patterned ||
            !program.types.kind(executor).same(kindNominal)
        ) {
            return false;
        }
        const form = program.classForm(executor);
        if (form === null || form.external === null) {
            return false;
        }
    }
    return true;
}

export function validateProgram(program: Program): boolean {
    if (!validDriver(program)) {
        return false;
    }
    const rows: borrow<ProgramRows> = program.rows;
    if (!validValueGraph(rows) || !validDeclarations(program)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.values(); i += 1) {
        const id = new Id<Constant>(i);
        const value = program.value(id);
        if (!validConstant(program, value, id)) {
            return false;
        }
        if (is<AggregateConstant | FilledConstant>(value) && !validArray(program, value)) {
            return false;
        }
    }
    const main = program.main;
    if (main !== null) {
        program.instance(main);
    }
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const entry = program.entry(i);
        program.module(entry.root);
        if (!program.libraryRoot(entry.root)) {
            return false;
        }
        if (!program.validOrigin(entry.origin) || !program.site(entry.origin).module.same(entry.root)) {
            return false;
        }
        program.instance(entry.instance);
    }
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        program.module(alias.root);
        if (!program.libraryRoot(alias.root)) {
            return false;
        }
        if (!program.validOrigin(alias.origin)) {
            return false;
        }
        program.types.kind(alias.type);
    }
    // The language declares ast for evaluation only. A user external can have the same spelling.
    for (let i: uint32 = 0; i < rows.externals.count(); i += 1) {
        const row = rows.externals.at(new Id<ExternalKey>(i));
        if (!program.validOrigin(row.origin) || !validSignature(program, row.signature)) {
            return false;
        }
        if (program.module(row.module).language()) {
            return false;
        }
        const device = row.rules.effects.device;
        if ((device !== null && device.implemented) !== (row.deviceBody !== null)) {
            return false;
        }
        if (row.deviceBody !== null && row.deviceBody.position >= rows.instances.count()) {
            return false;
        }
    }
    const contents = new TypeContents(program);
    for (let i: uint32 = 0; i < rows.deliveries.count(); i += 1) {
        if (!validDelivery(program, rows.deliveries.at(new Id<DeliveryKey>(i)))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rows.instances.count(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const instance = rows.instances.at(id);
        if (!program.validOrigin(instance.origin)) {
            return false;
        }
        program.module(instance.module);
        if (instance.code.body.captures.count !== 0) {
            return false;
        }
        const closed = new ClosedConditions(program, contents, instance.code, instance.form, id);
        if (!validOwners(closed, instance.signature, false)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rows.closures.count(); i += 1) {
        const closure = rows.closures.at(new Id<ClosureKey>(i));
        if (!program.validOrigin(closure.origin) || closure.owner.position >= program.instances()) {
            return false;
        }
        const closed = new ClosedConditions(program, contents, closure.code, closure.form, closure.owner);
        if (!validOwners(closed, closure.signature, program.callableOnce(closure.type))) {
            return false;
        }
    }
    return true;
}
