import type { ExternalHead } from "./bounded.js";
import { CallbackExecutor } from "../../source/facts.js";
import { None } from "../../source/conditions.js";
import { AnyThread, Ends, Fails, Reenters, Requires, RuntimeRole, subjectWhole } from "../../source/facts.js";
// Check runtime contracts at declaration. Only the checked role and types reach a writer.
import { sendable, shareable } from "../../names/declarations/standard.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { OperationRule } from "../../source/external.js";
import { Accepts, calledDuring, calledForeign, calledLater, calledRepeated, CallTime, independentSlot, Keeps, slotOperation, subjectInput } from "../../source/facts.js";
import type { Item } from "../../source/items.js";
import { type Kind, kindAbsence, kindArray, kindBoolean, kindCallable, kindError, kindInt32, kindInt64, kindList,
    kindNever, kindNominal, kindShared, kindSlice, kindString, kindTask, kindUInt32, kindUnion, kindVariable, kindVoid } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import { ruleOf } from "./categories.js";

function pointer(key: string): boolean {
    return key === "pointer.address" || key === "pointer.view" || key === "pointer.edit"
        || key === "pointer.heapAllocate" || key === "pointer.freeBlock" || key === "pointer.copyPrefix"
        || key === "pointer.cast" || key === "pointer.offset" || key === "pointer.read" || key === "pointer.write";
}

function unfilled(key: string): boolean {
    return key === "memory.list" || key === "memory.array";
}

function vectorOperation(key: string): boolean {
    return key === "simd.pack" || key === "simd.lanes" || key === "simd.load" || key === "simd.store" || key === "simd.gather";
}

function nominal(bindings: Bindings, types: Types, type: TypeId, key: string): boolean {
    if (!types.kind(type).same(kindNominal)) return false;
    const rule = ruleOf(bindings, types.nominalOwner(type));
    return rule !== null && (rule.runtime ?? "") === key;
}

// The target reader verifies the exact closed set of native payload identities.
function payload(types: Types, type: TypeId): boolean {
    if (types.open(type)) return false;
    if (!types.kind(type).same(kindUnion)) return types.kind(type).same(kindNominal);
    for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
        if (!types.kind(types.alternative(type, i)).same(kindNominal)) return false;
    }
    return true;
}

function callback(types: Types, type: TypeId, inputs: uint32): boolean {
    if (!types.kind(type).same(kindCallable) || types.parameterCount(type) !== inputs) return false;
    // A generic worker may return a value derived from its owned input. The thread proof checks both closed types.
    const result = types.resultBinding(type);
    if (!result.access.value()) return false;
    for (let i: uint32 = 0; i < result.count(); i += 1) {
        const source = result.at(i).parameter;
        if (inputs !== 1 || source === null || source !== 0) return false;
    }
    return inputs === 0 || types.parameterAccess(type, 0).owned();
}

// The broker takes exactly the live question that it hands to task.suspend.
export function liveQuestion(types: Types, type: TypeId): boolean {
    return callback(types, type, 0) && types.kind(types.resultType(type)).same(kindBoolean);
}

export function action(types: Types, type: TypeId): boolean {
    return callback(types, type, 0) && types.kind(types.resultType(type)).same(kindVoid);
}

function detail(types: Types, type: TypeId, text: boolean): boolean {
    const count: uint32 = text ? 3 : 2;
    if (!types.kind(type).same(kindUnion) || types.alternativeCount(type) !== count) return false;
    for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
        const kind = types.kind(types.alternative(type, i));
        if (kind.same(kindAbsence)) continue;
        if (text ? !kind.same(kindInt32) && !kind.same(kindString) : !kind.same(kindUInt32)) return false;
    }
    return true;
}

function optionalNominal(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindUnion) || types.alternativeCount(type) !== 2) return false;
    const left = types.kind(types.alternative(type, 0));
    const right = types.kind(types.alternative(type, 1));
    return (left.same(kindAbsence) && right.same(kindNominal)) || (left.same(kindNominal) && right.same(kindAbsence));
}

export function registration(types: Types, type: TypeId): boolean {
    if (!callback(types, type, 1) || !types.kind(types.resultType(type)).same(kindVoid)) return false;
    const resume = types.parameterType(type, 0);
    if (!callback(types, resume, 1) || !types.kind(types.resultType(resume)).same(kindVoid)) return false;
    const error = types.parameterType(resume, 0);
    if (!types.kind(error).same(kindUnion) || types.alternativeCount(error) !== 2) return false;
    const left = types.kind(types.alternative(error, 0));
    const right = types.kind(types.alternative(error, 1));
    return (left.same(kindAbsence) && right.same(kindError)) || (left.same(kindError) && right.same(kindAbsence));
}

// A runtime call must never be allowed to keep or invoke an input contrary to its declaration.
// A worker can enter immediately or later. A reference predicate is repeatedly
// called only after registration. The other runtime callbacks have one call time.
function calls(item: Item, slot: uint32, time: CallTime, passes: boolean): boolean {
    const foreign = time.same(calledForeign);
    const during = foreign || time.same(calledDuring);
    const later = foreign || time.same(calledLater) || time.same(calledRepeated);
    let repeated = false;
    let entered = false;
    let deferred = false;
    let worker = false;
    let handled = false;
    let keeps = true;
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (!row.subject.same(subjectInput) || row.position !== slot) continue;
        const fact = row.fact;
        if (is<Keeps>(fact)) keeps = fact.possible;
        else if (is<Accepts>(fact)) handled = fact.errors && !fact.kernel && fact.passes === passes;
        else if (is<CallTime>(fact)) {
            if (fact.same(calledDuring)) entered = true;
            else if (fact.same(calledLater)) deferred = true;
            else if (fact.same(calledForeign)) worker = true;
            else if (fact.same(calledRepeated)) repeated = true;
            else return false;
        }
    }
    return handled && entered === during && deferred === later && worker === foreign && keeps === later
        && repeated === time.same(calledRepeated);
}

function task(types: Types, type: TypeId): boolean {
    return types.kind(type).same(kindTask) && types.kind(types.argument(type, 0)).same(kindVoid);
}

export class RuntimeSignature implements ImplicitlyCopyable {
    readonly key: string;
    readonly declaration: DeclarationId;
    readonly type: TypeId;
    readonly result: TypeId;
    readonly arity: uint32;

    constructor(key: string, declaration: DeclarationId, type: TypeId, result: TypeId, arity: uint32) {
        this.key = key;
        this.declaration = declaration;
        this.type = type;
        this.result = result;
        this.arity = arity;
    }

    private parameter(types: Types, type: TypeId, slot: uint32): boolean {
        if (!types.kind(type).same(kindVariable)) return false;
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
        return nominal(bindings, types, type, "simd.Packed") && types.argumentCount(type) === 2
            && this.parameter(types, types.argument(type, 0), 0) && this.parameter(types, types.argument(type, 1), 1);
    }

    private address(bindings: Bindings, types: Types, type: TypeId): boolean {
        return nominal(bindings, types, type, "pointer.Pointer") && types.argumentCount(type) === 1
            && this.parameter(types, types.argument(type, 0), 0);
    }

    private vector(bindings: Bindings, types: Types, key: string, count: uint32): boolean {
        if (types.bounds.numbers(this.declaration, 0) === null || count === 0) return false;
        const first = types.parameterType(this.type, 0);
        if (key === "simd.pack") return count === 1 && this.array(types, first) && this.packed(bindings, types, this.result);
        if (key === "simd.lanes") return count === 1 && this.packed(bindings, types, first) && this.array(types, this.result);
        if (key === "simd.store") return count === 3 && this.packed(bindings, types, first)
            && this.range(types, types.parameterType(this.type, 1), kindSlice) && this.input(types, 2, kindUInt32)
            && types.kind(this.result).same(kindVoid);
        if (count !== 2 || !this.range(types, first, kindSlice) || !this.array(types, this.result)) return false;
        if (key === "simd.load") return this.input(types, 1, kindUInt32);
        const positions = types.parameterType(this.type, 1);
        return key === "simd.gather" && types.kind(positions).same(kindArray)
            && types.kind(types.argument(positions, 0)).same(kindUInt32) && this.parameter(types, types.extent(positions), 1);
    }

    private memory(bindings: Bindings, types: Types, key: string, count: uint32): boolean {
        if (this.arity === 0 || !types.bounds.plainBound(this.declaration, 0)) return false;
        if (this.arity === 2) {
            const width = types.bounds.binderDomain(this.declaration, 1);
            if (width === null || !types.kind(width).same(kindUInt32)) return false;
            if (key === "memory.array") return count === 0 && this.array(types, this.result);
            return this.vector(bindings, types, key, count);
        }
        if (this.arity !== 1 || count === 0) return false;
        if (key === "memory.list") return count === 1 && this.input(types, 0, kindUInt32) && this.range(types, this.result, kindList);
        const first = types.parameterType(this.type, 0);
        if (key === "pointer.heapAllocate") return count === 1 && this.input(types, 0, kindUInt32)
            && this.address(bindings, types, this.result);
        if (key === "pointer.freeBlock" || key === "pointer.copyPrefix") {
            if (!types.kind(this.result).same(kindVoid) || !this.address(bindings, types, first)) return false;
            if (key === "pointer.freeBlock") return count === 2 && this.input(types, 1, kindUInt32);
            return count === 3 && first.same(types.parameterType(this.type, 1)) && this.input(types, 2, kindUInt32);
        }
        if (key === "pointer.address") return count === 1 && this.range(types, first, kindSlice) && this.address(bindings, types, this.result);
        if (!this.address(bindings, types, first) || !this.range(types, this.result, kindSlice)) return false;
        if (key === "pointer.view") return count === 2 && this.input(types, 1, kindUInt32);
        return key === "pointer.edit" && count === 3 && this.input(types, 1, kindUInt32) && this.input(types, 2, kindUInt32);
    }

    private launch(bindings: Bindings, types: Types, count: uint32, item: Item): boolean {
        const result = this.result;
        if (count !== 3 || !types.kind(result).same(kindVoid)) return false;
        const queue = types.parameterType(this.type, 0);
        if (!types.kind(queue).same(kindNominal)) return false;
        const rule = ruleOf(bindings, types.nominalOwner(queue));
        if (rule === null || !rule.handle() || !rule.identity || rule.runtime !== null) return false;
        const kernel = types.parameterType(this.type, 2);
        if (!types.kind(kernel).same(kindCallable) || types.parameterCount(kernel) !== 1
            || !types.parameterAccess(kernel, 0).read() || !types.kind(types.resultType(kernel)).same(kindVoid)
            || !nominal(bindings, types, types.parameterType(kernel, 0), "gpu.at")) return false;
        for (let i: uint32 = 0; i < item.count(); i += 1) {
            const row = item.at(i);
            const fact = row.fact;
            if (row.subject.same(subjectInput) && row.position === 2 && is<Accepts>(fact) && fact.kernel) return true;
        }
        return false;
    }

    private executor(bindings: Bindings, types: Types, key: string, count: uint32, item: Item): boolean {
        const result = this.result;
        if (slotOperation(key)) {
            if (this.arity !== 1 || count !== 1 || types.bounds.binderDomain(this.declaration, 0) !== null) return false;
            if (key === "process.slot" && (!types.bounds.threadBound(this.declaration, 0, sendable)
                || !types.bounds.threadBound(this.declaration, 0, shareable))) return false;
            const create = types.parameterType(this.type, 0);
            return callback(types, create, 0) && this.parameter(types, types.resultType(create), 0)
                && this.range(types, result, kindShared) && calls(item, 0, calledDuring, true);
        }
        if (key === "task.spawn" || key === "thread.spawn") {
            if (this.arity !== 1 || count !== 1 || !types.bounds.threadBound(this.declaration, 0, sendable)) return false;
            const job = types.parameterType(this.type, 0);
            if (!callback(types, job, 0) || !types.callableOnce(job) || !types.threadQualified(job, sendable)
                || types.threadQualified(job, shareable) || !this.parameter(types, types.resultType(job), 0)
                || !calls(item, 0, calledForeign, false)) return false;
            const handle = key === "task.spawn" ? types.kind(result).same(kindTask) : nominal(bindings, types, result, "thread.handle");
            return handle && this.parameter(types, types.argument(result, 0), 0);
        }
        if (this.arity !== 0) return false;
        if (key === "failure.claim") return count === 1 && this.input(types, 0, kindError) && types.kind(result).same(kindBoolean);
        if (key === "failure.detail") return count === 1 && this.input(types, 0, kindError) && optionalNominal(types, result);
        if (key === "failure.damaged") return count === 1 && this.input(types, 0, kindString) && types.kind(result).same(kindNever);
        if (key === "failure.host") return count === 4 && detail(types, types.parameterType(this.type, 0), false)
            && detail(types, types.parameterType(this.type, 1), true) && this.input(types, 2, kindString)
            && this.input(types, 3, kindString) && types.kind(result).same(kindNever);
        if (key === "target.linux") return count === 0 && types.kind(result).same(kindBoolean);
        if (key === "gpu.launch") return this.launch(bindings, types, count, item);
        if (key === "loop.idle") return count === 0 && types.kind(result).same(kindInt64);
        if (key === "diagnostics.stack") return count === 0 && types.kind(result).same(kindString);
        if (count === 0) return false;
        const first = types.parameterType(this.type, 0);
        if (key === "task.uncaught") return count === 1 && this.input(types, 0, kindError) && types.kind(result).same(kindVoid);
        if (key === "task.background") return count === 1 && task(types, first) && action(types, result);
        if (key === "task.microtask") return count === 1 && action(types, first) && types.kind(result).same(kindVoid)
            && calls(item, 0, calledLater, false);
        if (key === "task.suspend") {
            if ((count !== 2 && count !== 3) || !task(types, result) || !registration(types, first)
                || !action(types, types.parameterType(this.type, 1)) || !calls(item, 0, calledDuring, false)
                || !calls(item, 1, calledLater, false)) return false;
            if (count === 2) return true;
            const query = types.parameterType(this.type, 2);
            return liveQuestion(types, query) && calls(item, 2, calledRepeated, false);
        }
        // The reader also checks exact payload identity at adoption and projection.
        if (key === "io.adopt") return count === 1 && payload(types, first) && nominal(bindings, types, result, "io.endpoint");
        if (key === "io.file") return count === 1 && nominal(bindings, types, first, "io.lease") && payload(types, result);
        if (key === "io.standard") return count === 1 && this.input(types, 0, kindInt32) && nominal(bindings, types, result, "io.endpoint");
        if (key === "io.close") return count === 1 && nominal(bindings, types, first, "io.endpoint") && types.kind(result).same(kindVoid);
        return key === "timer.start" && count === 2 && this.input(types, 0, kindUInt32)
            && this.input(types, 1, kindBoolean) && task(types, result);
    }

    matches(bindings: Bindings, types: Types, owner: TypeId | null, receiver: PassingMode | null, item: Item): boolean {
        const key = this.key;
        if (!access(key, types, this.type)) return false;
        const count = types.parameterCount(this.type);
        if (owner !== null) {
            if (key === "pointer.cast") return count === 0 && receiver !== null && receiver.read()
                && this.arity === 1 && types.bounds.plainBound(this.declaration, 0) && types.bounds.numbers(this.declaration, 0) === null
                && nominal(bindings, types, owner, "pointer.Pointer") && this.address(bindings, types, this.result)
                && types.nominalOwner(owner).same(types.nominalOwner(this.result));
            if (this.arity !== 0) return false;
            if (key === "thread.join") return count === 0 && receiver !== null && receiver.owned()
                && nominal(bindings, types, owner, "thread.handle") && types.argumentCount(owner) === 1
                && types.argument(owner, 0).same(this.result);
            if (pointer(key)) {
                if (receiver === null || !receiver.read() || !nominal(bindings, types, owner, "pointer.Pointer")
                    || types.argumentCount(owner) !== 1) return false;
                const element = types.argument(owner, 0);
                if (key === "pointer.offset") return count === 1 && this.input(types, 0, kindInt64) && this.result.same(owner);
                if (key === "pointer.read") return count === 0 && this.result.same(element);
                return key === "pointer.write" && count === 1 && types.parameterType(this.type, 0).same(element)
                    && types.kind(this.result).same(kindVoid);
            }
            if (count !== 0 || receiver === null || !receiver.read()) return false;
            if (key === "io.acquire") return nominal(bindings, types, owner, "io.endpoint") && nominal(bindings, types, this.result, "io.lease");
            if (!nominal(bindings, types, owner, "io.lease")) return false;
            return key === "io.descriptor" && types.kind(this.result).same(kindInt32);
        }
        if (receiver !== null) return false;
        if (vectorOperation(key) || unfilled(key) || pointer(key)) {
            return this.memory(bindings, types, key, count);
        }
        return this.executor(bindings, types, key, count, item);
    }
}

// Check the modes even when the element happens to be implicitly copyable.
function access(key: string, types: Types, signature: TypeId): boolean {
    const result = types.resultBinding(signature);
    if (key === "io.file" || key === "pointer.view" || key === "pointer.edit") {
        if (result.count() !== 1 || (key === "pointer.edit" ? !result.access.mutable() : !result.access.read())) return false;
        const source = result.at(0).parameter;
        if (source === null || source !== 0) return false;
    } else if (!result.access.value() || result.count() !== 0) return false;
    for (let index: uint32 = 0; index < types.parameterCount(signature); index += 1) {
        const mode = types.parameterAccess(signature, index);
        const take = key === "task.suspend" || key === "task.spawn" || key === "thread.spawn" || key === "task.background"
            || key === "task.microtask" || key === "task.uncaught" || slotOperation(key) || key === "io.adopt";
        if (key === "pointer.address" && index === 0 && mode.read()) continue;
        const change = (index === 0 && (key === "failure.claim" || key === "pointer.address" || key === "pointer.edit"))
            || (index === 1 && key === "simd.store");
        if (take ? !mode.owned() : change ? !mode.mutable() : !mode.read()) return false;
    }
    return true;
}

// Entry callbacks change where the job runs. A receiver supplies the live
// executor synchronously. A worker can consume only a transferable job.
export function callbackContexts(types: Types, head: ExternalHead, item: Item): boolean {
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        const fact = row.fact;
        if (!is<CallbackExecutor>(fact)) continue;
        const slot = row.position;
        if (slot >= types.parameterCount(head.signature) || !types.parameterAccess(head.signature, slot).owned()) return false;
        const type = types.parameterType(head.signature, slot);
        if (!action(types, type) || !types.callableOnce(type)) return false;
        const contract = types.at(type).contract;
        if (fact.fresh ? contract === null || !contract.sends : head.receiver === null || !head.receiver.read()) return false;
        if (!contextFacts(item, slot, fact.fresh)) return false;
    }
    return true;
}

function contextFacts(item: Item, slot: uint32, fresh: boolean): boolean {
    let keeps = false;
    let accepts = false;
    let time = false;
    let foreign = false;
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (row.position !== slot || !row.subject.same(subjectInput)) continue;
        const fact = row.fact;
        if (is<Keeps>(fact)) keeps = fact.possible === fresh;
        else if (is<Accepts>(fact)) accepts = fact.errors && !fact.kernel && fact.passes !== fresh;
        else if (is<CallTime>(fact)) {
            if (fact.same(calledForeign)) foreign = true;
            else if (fact.same(fresh ? calledLater : calledDuring)) time = true;
            else return false;
        }
    }
    return keeps && accepts && time && foreign === fresh;
}

// A system decision may remove an import before the reader runs. Require the
// full non-failing, unconditional contract at that point and at final admission.
export function systemContract(item: Item): boolean {
    let role = false;
    let pure = false;
    let independent = false;
    let safe = false;
    let direct = false;
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (!row.subject.same(subjectWhole)) return false;
        const fact = row.fact;
        if (is<RuntimeRole>(fact)) role = fact.key === "target.linux";
        else if (is<Fails>(fact) && fact.name === "fails") pure = !fact.possible;
        else if (is<Reenters>(fact)) direct = !fact.possible;
        else if (is<AnyThread>(fact)) independent = true;
        else if (is<Requires>(fact)) safe = is<None>(fact.evidence);
        else if (!is<Ends>(fact) || !fact.possible) return false;
    }
    return role && pure && independent && safe && direct;
}

export function runtimeEffects(key: string, effects: OperationRule, reenters: boolean | null): boolean {
    const stops = key === "failure.host" || key === "failure.damaged";
    const independent = stops || key === "thread.spawn" || key === "thread.join"
        || independentSlot(key) || key === "failure.detail" || key === "failure.claim" || key === "target.linux" || key === "task.spawn" || key === "io.adopt" || key === "io.acquire" || key === "io.file"
        || key === "io.descriptor" || key === "io.standard" || key === "io.close"
        || pointer(key) || unfilled(key) || vectorOperation(key);
    const unsafe = (pointer(key) && key !== "pointer.heapAllocate" && key !== "pointer.cast") || unfilled(key) || key === "simd.load"
        || key === "simd.store" || key === "simd.gather";
    const fails = key !== "failure.claim" && key !== "failure.detail" && key !== "failure.damaged" && key !== "target.linux" && key !== "task.uncaught" && key !== "io.adopt" && key !== "io.descriptor"
        && key !== "memory.array" && (!pointer(key) || key === "pointer.heapAllocate") && !vectorOperation(key);
    const nested = key === "task.suspend" || key === "task.uncaught" || slotOperation(key);
    if (reenters === null || reenters !== nested || independent !== effects.independent || fails !== effects.mayFail
        || unsafe !== (effects.condition !== null) || (effects.ends !== null && effects.ends === stops)) return false;
    if (slotOperation(key) && !effects.noResultCalls) return false;
    const device = effects.device;
    if (key === "simd.pack" || key === "simd.lanes") {
        if (device === null || (device.role ?? "") !== "uniform") return false;
    } else if (device !== null) return false;
    if ((key === "task.spawn" || key === "task.suspend" || key === "timer.start")
        && (!effects.executionMayFail || !effects.closeMayFail)) return false;
    return true;
}
