import { assumes } from "../../types/relations/relations.js";
import { scalarChoices } from "../../types/formation/scalar-choices.js";
import { vectorElements } from "./numeric-bounds.js";
import { StaticInput } from "../../types/formation/bounds.js";
import { plainStorage, sendable, shareable } from "../../names/declarations/standard.js";
import type { ExternalHead } from "./bounded.js";
import {
    CallbackExecutor,
    type RuntimeRole,
    roleGpuAt,
    rolePointer,
    roleSimdPacked,
    roleGpuLaunch,
    roleTargetLinux,
    roleTaskBackground,
    roleTaskSuspend,
    roleFailureHost,
    roleFailureClaim,
    roleMemoryList,
    roleMemoryArray,
    rolePointerAddress,
    rolePointerCopyPrefix,
    rolePointerCast,
    rolePointerRead,
    rolePointerWrite,
    rolePointerOffset,
    roleSimdPack,
    roleSimdLanes,
    roleSimdLoad,
    roleSimdStore,
    roleSimdGather,
} from "../../source/facts.js";
// Check runtime contracts at declaration. Only the checked role and types reach a writer.
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { OperationRule } from "../../source/external.js";
import {
    Accepts,
    calledDuring,
    calledForeign,
    calledLater,
    calledRepeated,
    CallTime,
    Keeps,
    subjectInput,
} from "../../source/facts.js";
import type { Item } from "../../source/items.js";
import {
    type Kind,
    kindAbsence,
    kindArray,
    kindBoolean,
    kindCallable,
    kindError,
    kindInt32,
    kindInt64,
    kindList,
    kindNever,
    kindNominal,
    kindRecord,
    kindSlice,
    kindString,
    kindTask,
    kindUInt32,
    kindUnion,
    kindVariable,
    kindVoid,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import { ruleOf } from "./categories.js";

function pointer(key: RuntimeRole): boolean {
    return (
        rolePointerAddress.same(key) ||
        rolePointerCopyPrefix.same(key) ||
        rolePointerCast.same(key) ||
        rolePointerOffset.same(key) ||
        rolePointerRead.same(key) ||
        rolePointerWrite.same(key)
    );
}

function unfilled(key: RuntimeRole): boolean {
    return roleMemoryList.same(key) || roleMemoryArray.same(key);
}

function vectorOperation(key: RuntimeRole): boolean {
    return (
        roleSimdPack.same(key) ||
        roleSimdLanes.same(key) ||
        roleSimdLoad.same(key) ||
        roleSimdStore.same(key) ||
        roleSimdGather.same(key)
    );
}

function nominal(bindings: Bindings, types: Types, type: TypeId, key: RuntimeRole): boolean {
    if (!types.kind(type).same(kindNominal)) {
        return false;
    }
    const rule = ruleOf(bindings, types.nominalOwner(type));
    return rule !== null && key.same(rule.runtime);
}

function callback(types: Types, type: TypeId, inputs: uint32): boolean {
    if (!types.kind(type).same(kindCallable) || types.parameterCount(type) !== inputs) {
        return false;
    }
    const result = types.resultBinding(type);
    if (!result.access.value() || result.count() !== 0) {
        return false;
    }
    return inputs === 0 || types.parameterAccess(type, 0).owned();
}

// The broker takes exactly the live question that it hands to task.suspend.
function liveQuestion(types: Types, type: TypeId): boolean {
    return (
        callback(types, type, 0) && !types.callableOnce(type) && types.kind(types.resultType(type)).same(kindBoolean)
    );
}

function action(types: Types, type: TypeId): boolean {
    return callback(types, type, 0) && types.kind(types.resultType(type)).same(kindVoid);
}

function detail(types: Types, type: TypeId, text: boolean): boolean {
    const count: uint32 = text ? 3 : 2;
    if (!types.kind(type).same(kindUnion) || types.alternativeCount(type) !== count) {
        return false;
    }
    for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
        const kind = types.kind(types.alternative(type, i));
        if (kind.same(kindAbsence)) {
            continue;
        }
        if (text ? !kind.same(kindInt32) && !kind.same(kindString) : !kind.same(kindUInt32)) {
            return false;
        }
    }
    return true;
}

function registration(types: Types, type: TypeId): boolean {
    if (!callback(types, type, 1) || types.callableOnce(type) || !types.kind(types.resultType(type)).same(kindVoid)) {
        return false;
    }
    const resume = types.parameterType(type, 0);
    if (
        !callback(types, resume, 1) ||
        types.callableOnce(resume) ||
        !types.kind(types.resultType(resume)).same(kindVoid)
    ) {
        return false;
    }
    const error = types.parameterType(resume, 0);
    if (!types.kind(error).same(kindUnion) || types.alternativeCount(error) !== 2) {
        return false;
    }
    const left = types.kind(types.alternative(error, 0));
    const right = types.kind(types.alternative(error, 1));
    return (left.same(kindAbsence) && right.same(kindError)) || (left.same(kindError) && right.same(kindAbsence));
}

function detachment(types: Types, type: TypeId): boolean {
    return action(types, type) && !types.callableOnce(type);
}

export function failureReporter(types: Types, type: TypeId): boolean {
    return (
        callback(types, type, 2) &&
        types.kind(types.parameterType(type, 0)).same(kindError) &&
        types.parameterAccess(type, 1).read() &&
        types.kind(types.parameterType(type, 1)).same(kindBoolean) &&
        types.kind(types.resultType(type)).same(kindVoid)
    );
}

// Only the wake action can pass to another thread. The stop action and
// both callbacks use the owner's ordinary callable convention.
export function frameInstaller(types: Types, type: TypeId): boolean {
    if (!callback(types, type, 3)) {
        return false;
    }
    const poll = types.parameterType(type, 0);
    const end = types.parameterType(type, 1);
    if (
        !callback(types, poll, 0) ||
        !types.baseType(poll).same(poll) ||
        !types.parameterAccess(type, 1).owned() ||
        !detachment(types, end) ||
        !types.baseType(end).same(end) ||
        !types.parameterAccess(type, 2).read() ||
        !types.kind(types.parameterType(type, 2)).same(kindBoolean)
    ) {
        return false;
    }
    const status = types.resultType(poll);
    if (!types.kind(status).same(kindUnion) || types.alternativeCount(status) !== 2) {
        return false;
    }
    const first = types.kind(types.alternative(status, 0));
    const second = types.kind(types.alternative(status, 1));
    if (
        !(first.same(kindBoolean) && second.same(kindAbsence)) &&
        !(first.same(kindAbsence) && second.same(kindBoolean))
    ) {
        return false;
    }
    const rights = types.resultType(type);
    if (!types.kind(rights).same(kindRecord) || types.argumentCount(rights) !== 2) {
        return false;
    }
    const stop = types.fieldPosition(rights, "stop");
    const wake = types.fieldPosition(rights, "wake");
    if (stop === null || wake === null || !types.argument(rights, stop).same(end)) {
        return false;
    }
    const signal = types.argument(rights, wake);
    return (
        types.baseType(signal).same(end) &&
        types.threadQualified(signal, sendable) &&
        !types.threadQualified(signal, shareable) &&
        !types.callableOnce(signal)
    );
}

export function installer(types: Types, type: TypeId): boolean {
    if (!callback(types, type, 4)) {
        return false;
    }
    // Delivery and resume accept exactly the same owned outcome.
    for (let i: uint32 = 1; i < 4; i += 1) {
        if (!types.parameterAccess(type, i).owned()) {
            return false;
        }
    }
    const register = types.parameterType(type, 0);
    const detach = types.parameterType(type, 1);
    const question = types.parameterType(type, 2);
    const deliver = types.parameterType(type, 3);
    if (
        !registration(types, register) ||
        !types.parameterType(register, 0).same(deliver) ||
        !detachment(types, detach) ||
        !types.resultType(type).same(detach)
    ) {
        return false;
    }
    if (!types.kind(question).same(kindUnion) || types.alternativeCount(question) !== 2) {
        return false;
    }
    const left = types.alternative(question, 0);
    const right = types.alternative(question, 1);
    return types.kind(left).same(kindAbsence)
        ? liveQuestion(types, right)
        : types.kind(right).same(kindAbsence) && liveQuestion(types, left);
}

// Registration is synchronous. Detach runs later and the live question can repeat.
function calls(item: Item, slot: uint32, time: CallTime): boolean {
    const during = time.same(calledDuring);
    const later = time.same(calledLater) || time.same(calledRepeated);
    let repeated = false;
    let entered = false;
    let deferred = false;
    let handled = false;
    let keeps = true;
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (!row.subject.same(subjectInput) || row.position !== slot) {
            continue;
        }
        const fact = row.fact;
        if (is<Keeps>(fact)) {
            keeps = fact.possible;
        } else if (is<Accepts>(fact)) {
            handled = fact.errors && !fact.kernel && !fact.passes;
        } else if (is<CallTime>(fact)) {
            if (fact.same(calledDuring)) {
                entered = true;
            } else if (fact.same(calledLater)) {
                deferred = true;
            } else if (fact.same(calledRepeated)) {
                repeated = true;
            } else {
                return false;
            }
        }
    }
    return (
        handled && entered === during && deferred === later && keeps === later && repeated === time.same(calledRepeated)
    );
}

function task(types: Types, type: TypeId): boolean {
    return types.kind(type).same(kindTask) && types.kind(types.argument(type, 0)).same(kindVoid);
}

export class RuntimeSignature implements ImplicitlyCopyable {
    readonly key: RuntimeRole;
    readonly declaration: DeclarationId;
    readonly type: TypeId;
    readonly result: TypeId;
    readonly arity: uint32;

    constructor(key: RuntimeRole, declaration: DeclarationId, type: TypeId, result: TypeId, arity: uint32) {
        this.key = key;
        this.declaration = declaration;
        this.type = type;
        this.result = result;
        this.arity = arity;
    }

    private parameter(types: Types, type: TypeId, slot: uint32): boolean {
        if (!types.kind(type).same(kindVariable)) {
            return false;
        }
        const binder = types.variable(type);
        return binder.declaration.same(this.declaration) && binder.position === slot;
    }

    private input(types: Types, index: uint32, kind: Kind): boolean {
        return types.kind(types.parameterType(this.type, index)).same(kind);
    }

    private range(types: Types, type: TypeId, kind: Kind): boolean {
        return types.kind(type).same(kind) && this.parameter(types, types.argument(type, 0), 0);
    }

    private array(types: Types, type: TypeId): boolean {
        return this.range(types, type, kindArray) && this.parameter(types, types.extent(type), 1);
    }

    private packed(bindings: Bindings, types: Types, type: TypeId): boolean {
        return (
            nominal(bindings, types, type, roleSimdPacked) &&
            types.argumentCount(type) === 2 &&
            this.parameter(types, types.argument(type, 0), 0) &&
            this.parameter(types, types.argument(type, 1), 1)
        );
    }

    private address(bindings: Bindings, types: Types, type: TypeId): boolean {
        return (
            nominal(bindings, types, type, rolePointer) &&
            types.argumentCount(type) === 1 &&
            this.parameter(types, types.argument(type, 0), 0)
        );
    }

    private plainElement(types: Types): boolean {
        const entry = types.parameterAt(this.declaration, 0);
        return entry !== null && assumes(types, entry, plainStorage);
    }

    private unrestrictedElement(types: Types): boolean {
        const entry = types.parameterAt(this.declaration, 0);
        return entry !== null && assumes(types, entry, plainStorage) && scalarChoices(types, entry) === null;
    }

    private vector(bindings: Bindings, types: Types, key: RuntimeRole, count: uint32): boolean {
        const entry = types.parameterAt(this.declaration, 0);
        if (entry === null || !vectorElements(types, entry) || count === 0) {
            return false;
        }
        const first = types.parameterType(this.type, 0);
        if (roleSimdPack.same(key)) {
            return count === 1 && this.array(types, first) && this.packed(bindings, types, this.result);
        }
        if (roleSimdLanes.same(key)) {
            return count === 1 && this.packed(bindings, types, first) && this.array(types, this.result);
        }
        if (roleSimdStore.same(key)) {
            return (
                count === 3 &&
                this.packed(bindings, types, first) &&
                this.range(types, types.parameterType(this.type, 1), kindSlice) &&
                this.input(types, 2, kindUInt32) &&
                types.kind(this.result).same(kindVoid)
            );
        }
        if (count !== 2 || !this.range(types, first, kindSlice) || !this.array(types, this.result)) {
            return false;
        }
        if (roleSimdLoad.same(key)) {
            return this.input(types, 1, kindUInt32);
        }
        const positions = types.parameterType(this.type, 1);
        return (
            roleSimdGather.same(key) &&
            types.kind(positions).same(kindArray) &&
            types.kind(types.argument(positions, 0)).same(kindUInt32) &&
            this.parameter(types, types.extent(positions), 1)
        );
    }

    private memory(bindings: Bindings, types: Types, key: RuntimeRole, count: uint32): boolean {
        if (this.arity === 0 || !this.plainElement(types)) {
            return false;
        }
        if (this.arity === 2) {
            const width = types.bounds.domain(this.declaration, 1);
            if (!is<StaticInput>(width) || !types.kind(width.domain).same(kindUInt32)) {
                return false;
            }
            if (roleMemoryArray.same(key)) {
                return count === 0 && this.array(types, this.result);
            }
            return this.vector(bindings, types, key, count);
        }
        if (this.arity !== 1 || count === 0) {
            return false;
        }
        if (roleMemoryList.same(key)) {
            return count === 1 && this.input(types, 0, kindUInt32) && this.range(types, this.result, kindList);
        }
        const first = types.parameterType(this.type, 0);
        if (rolePointerAddress.same(key)) {
            return count === 1 && this.range(types, first, kindSlice) && this.address(bindings, types, this.result);
        }
        return (
            rolePointerCopyPrefix.same(key) &&
            count === 3 &&
            types.kind(this.result).same(kindVoid) &&
            this.address(bindings, types, first) &&
            first.same(types.parameterType(this.type, 1)) &&
            this.input(types, 2, kindUInt32)
        );
    }

    private launch(bindings: Bindings, types: Types, count: uint32, item: Item): boolean {
        const result = this.result;
        if (count !== 3 || !types.kind(result).same(kindVoid)) {
            return false;
        }
        const queue = types.parameterType(this.type, 0);
        if (!types.kind(queue).same(kindNominal)) {
            return false;
        }
        const rule = ruleOf(bindings, types.nominalOwner(queue));
        if (rule === null || !rule.handle() || !rule.identity || rule.runtime !== null) {
            return false;
        }
        const kernel = types.parameterType(this.type, 2);
        if (
            !types.kind(kernel).same(kindCallable) ||
            types.parameterCount(kernel) !== 1 ||
            !types.parameterAccess(kernel, 0).read() ||
            !types.kind(types.resultType(kernel)).same(kindVoid) ||
            !nominal(bindings, types, types.parameterType(kernel, 0), roleGpuAt)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < item.count(); i += 1) {
            const row = item.at(i);
            const fact = row.fact;
            if (row.subject.same(subjectInput) && row.position === 2 && is<Accepts>(fact) && fact.kernel) {
                return true;
            }
        }
        return false;
    }

    private operation(bindings: Bindings, types: Types, key: RuntimeRole, count: uint32, item: Item): boolean {
        const result = this.result;
        if (this.arity !== 0) {
            return false;
        }
        if (roleFailureClaim.same(key)) {
            return count === 1 && this.input(types, 0, kindError) && types.kind(result).same(kindBoolean);
        }
        if (roleFailureHost.same(key)) {
            return (
                count === 4 &&
                detail(types, types.parameterType(this.type, 0), false) &&
                detail(types, types.parameterType(this.type, 1), true) &&
                this.input(types, 2, kindString) &&
                this.input(types, 3, kindString) &&
                types.kind(result).same(kindNever)
            );
        }
        if (roleTargetLinux.same(key)) {
            return count === 0 && types.kind(result).same(kindBoolean);
        }
        if (roleGpuLaunch.same(key)) {
            return this.launch(bindings, types, count, item);
        }
        if (count === 0) {
            return false;
        }
        const first = types.parameterType(this.type, 0);
        if (roleTaskBackground.same(key)) {
            return (
                count === 1 && task(types, first) && detachment(types, result) && types.baseType(result).same(result)
            );
        }
        if (roleTaskSuspend.same(key)) {
            if (
                (count !== 2 && count !== 3) ||
                !task(types, result) ||
                !registration(types, first) ||
                !detachment(types, types.parameterType(this.type, 1)) ||
                !calls(item, 0, calledDuring) ||
                !calls(item, 1, calledLater)
            ) {
                return false;
            }
            if (count === 2) {
                return true;
            }
            const query = types.parameterType(this.type, 2);
            return liveQuestion(types, query) && calls(item, 2, calledRepeated);
        }
        return false;
    }

    matches(bindings: Bindings, types: Types, owner: TypeId | null, receiver: PassingMode | null, item: Item): boolean {
        const key = this.key;
        if (!access(key, types, this.type)) {
            return false;
        }
        const count = types.parameterCount(this.type);
        if (owner !== null) {
            if (rolePointerCast.same(key)) {
                return (
                    count === 0 &&
                    receiver !== null &&
                    receiver.read() &&
                    this.arity === 1 &&
                    this.unrestrictedElement(types) &&
                    nominal(bindings, types, owner, rolePointer) &&
                    this.address(bindings, types, this.result) &&
                    types.nominalOwner(owner).same(types.nominalOwner(this.result))
                );
            }
            if (
                this.arity !== 0 ||
                receiver === null ||
                !receiver.read() ||
                !nominal(bindings, types, owner, rolePointer) ||
                types.argumentCount(owner) !== 1
            ) {
                return false;
            }
            const element = types.argument(owner, 0);
            if (rolePointerOffset.same(key)) {
                return count === 1 && this.input(types, 0, kindInt64) && this.result.same(owner);
            }
            if (rolePointerRead.same(key)) {
                return count === 0 && this.result.same(element);
            }
            return (
                rolePointerWrite.same(key) &&
                count === 1 &&
                types.parameterType(this.type, 0).same(element) &&
                types.kind(this.result).same(kindVoid)
            );
        }
        if (receiver !== null) {
            return false;
        }
        if (vectorOperation(key) || unfilled(key) || pointer(key)) {
            return this.memory(bindings, types, key, count);
        }
        return this.operation(bindings, types, key, count, item);
    }
}

// Check the modes even when the element happens to be implicitly copyable.
function access(key: RuntimeRole, types: Types, signature: TypeId): boolean {
    const result = types.resultBinding(signature);
    if (!result.access.value() || result.count() !== 0) {
        return false;
    }
    const take = roleTaskSuspend.same(key) || roleTaskBackground.same(key);
    for (let index: uint32 = 0; index < types.parameterCount(signature); index += 1) {
        const mode = types.parameterAccess(signature, index);
        if (rolePointerAddress.same(key) && index === 0 && mode.read()) {
            continue;
        }
        const change =
            (index === 0 && (roleFailureClaim.same(key) || rolePointerAddress.same(key))) ||
            (index === 1 && roleSimdStore.same(key));
        if (take ? !mode.owned() : change ? !mode.mutable() : !mode.read()) {
            return false;
        }
    }
    return true;
}

// Entry callbacks change where the job runs. A receiver supplies the live
// executor synchronously. A worker can consume only a transferable job.
export function callbackContexts(types: Types, head: ExternalHead, item: Item): boolean {
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        const fact = row.fact;
        if (!is<CallbackExecutor>(fact)) {
            continue;
        }
        const slot = row.position;
        if (slot >= types.parameterCount(head.signature) || !types.parameterAccess(head.signature, slot).owned()) {
            return false;
        }
        const type = types.parameterType(head.signature, slot);
        if (!action(types, type) || !types.callableOnce(type)) {
            return false;
        }
        const contract = types.at(type).contract;
        if (fact.fresh && (contract === null || !contract.sends)) {
            return false;
        }
        if (fact.owner === null && !fact.fresh && (head.receiver === null || !head.receiver.read())) {
            return false;
        }
        if (!contextFacts(item, slot, fact)) {
            return false;
        }
    }
    return true;
}

function contextFacts(item: Item, slot: uint32, context: CallbackExecutor): boolean {
    const retained = context.fresh || context.owner !== null;
    let keeps = false;
    let accepts = false;
    let time = false;
    let foreign = false;
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (row.position !== slot || !row.subject.same(subjectInput)) {
            continue;
        }
        const fact = row.fact;
        if (is<Keeps>(fact)) {
            keeps = fact.possible === retained;
        } else if (is<Accepts>(fact)) {
            accepts = !fact.kernel && fact.errors === (context.owner ?? true) && fact.passes !== retained;
        } else if (is<CallTime>(fact)) {
            if (fact.same(calledForeign)) {
                foreign = true;
            } else if (fact.same(retained ? calledLater : calledDuring)) {
                time = true;
            } else {
                return false;
            }
        }
    }
    return keeps && accepts && time && foreign === context.fresh;
}

export function runtimeEffects(key: RuntimeRole, effects: OperationRule, reenters: boolean | null): boolean {
    const stops = roleFailureHost.same(key);
    const independent =
        stops ||
        roleFailureClaim.same(key) ||
        roleTaskSuspend.same(key) ||
        roleTargetLinux.same(key) ||
        pointer(key) ||
        unfilled(key) ||
        vectorOperation(key);
    const unsafe =
        (pointer(key) && !rolePointerCast.same(key)) ||
        unfilled(key) ||
        roleSimdLoad.same(key) ||
        roleSimdStore.same(key) ||
        roleSimdGather.same(key);
    const fails =
        stops ||
        roleMemoryList.same(key) ||
        roleGpuLaunch.same(key) ||
        roleTaskBackground.same(key) ||
        roleTaskSuspend.same(key);
    const nested = roleTaskSuspend.same(key);
    if (
        reenters === null ||
        reenters !== nested ||
        independent !== effects.independent ||
        fails !== effects.mayFail ||
        unsafe !== (effects.condition !== null) ||
        (effects.ends !== null && effects.ends === stops)
    ) {
        return false;
    }
    const device = effects.device;
    if (roleSimdPack.same(key) || roleSimdLanes.same(key)) {
        if (device === null || (device.role ?? "") !== "uniform") {
            return false;
        }
    } else if (device !== null) {
        return false;
    }
    if (roleTaskBackground.same(key)) {
        return effects.needsExecutor;
    }
    return !roleTaskSuspend.same(key) || (effects.needsExecutor && effects.executionMayFail && effects.closeMayFail);
}
