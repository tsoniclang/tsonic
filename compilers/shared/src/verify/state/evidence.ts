import type { Points } from "./recording.js";
import type { IdList } from "../../base/identity/list.js";
import type { Target } from "../../core/operations/call.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { BodyForm } from "../../core/bodies/function.js";
import type { BodyId, DeliveryId, ExternalId, InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Field } from "../../core/storage/layout.js";
import type { Origin } from "../../core/storage/origin.js";
import { Error, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Input, PassingMode, TypeId } from "../../types/rows/type-rows.js";

// What the owner of a value has to do at its end.
class Duty implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Duty): boolean {
        return this.label === other.label;
    }
}

export type { Duty };

// The type is implicitly copyable.
export const dutyNothing = new Duty("nothing");
// The release only gives the storage back.
export const dutyPlain = new Duty("plain");
export const dutyRelease = new Duty("release");
// Somebody has to finish the value. It cannot be released.
export const dutyFinish = new Duty("finish");

// A place in a type that holds a loan. `depth` is the number of fields on the way.
export class LoanPosition implements ImplicitlyCopyable {
    // Owned for a function value and for an interface value, which can hold loans of any kind.
    readonly access: PassingMode;
    // The release of the whole value runs a hook that can reach the loan.
    readonly cleanup: boolean;
    readonly depth: uint32;
    // The type is open there, so a value can have a loan or not.
    readonly open: boolean;

    constructor(access: PassingMode, cleanup: boolean, depth: uint32, open: boolean) {
        this.access = access;
        this.cleanup = cleanup;
        this.depth = depth;
        this.open = open;
    }
}

// What a declared origin says: a loan in the result depends on an input. `result` is a loan position of the result, or
// zero if the result is a loan itself. `source` is a loan position of the input, or null for its storage.
export class OriginPromise implements ImplicitlyCopyable {
    readonly result: uint32;
    readonly input: uint32;
    readonly source: uint32 | null;
    readonly access: PassingMode;
    // False if the result has the loan only with some type arguments.
    readonly certain: boolean;

    constructor(result: uint32, input: uint32, source: uint32 | null, access: PassingMode, certain: boolean) {
        this.result = result;
        this.input = input;
        this.source = source;
        this.access = access;
        this.certain = certain;
    }
}

// The two path properties are independent.
export class PlacingPath implements ImplicitlyCopyable {
    readonly behind: boolean;
    readonly interior: boolean;
    constructor(behind: boolean, interior: boolean) {
        this.behind = behind;
        this.interior = interior;
    }
}

// Where a place can be that a loan of some type refers to, in a value of another type.
export class Placing implements ImplicitlyCopyable {
    readonly holds: boolean;
    // It can be in storage that is there after every loan.
    readonly lasts: boolean;
    // It can be a part, and not only the whole.
    readonly nested: boolean;
    // It can be behind a loan in the value. A function lends nothing that it has captured, so nothing is behind one.
    readonly behind: boolean;
    // A path to the requested type can cross the contents of an UnsafeCell.
    readonly interior: boolean;
    // The cost of the answer.
    readonly work: uint32;

    constructor(holds: boolean, lasts: boolean, nested: boolean, path: PlacingPath, work: uint32) {
        this.holds = holds;
        this.lasts = lasts;
        this.nested = nested;
        this.behind = path.behind;
        this.interior = path.interior;
        this.work = work;
    }
}

// What a body does not say by itself. There is one object for each body.
export interface Evidence {
    span(origin: Origin): Span;
    // Where a value came from. For a written move or copy that is the whole call and not only its operand.
    filled(origin: Origin): Span;
    // The destination of an assignment. For any other origin the same as `span`.
    place(origin: Origin): Span;
    // The name in the source at the root of the place that the origin names, and the name of the field at this depth
    // below the root. If there is none, the same as `span`.
    root(origin: Origin): Span;
    member(origin: Origin, depth: uint32): Span;
    // The name of the method if the origin is the receiver of a call, else null.
    method(origin: Origin): Span | null;
    // The whole declaration of the slot with this name.
    declaration(name: Origin): Span;
    // Only the private root of an explicit request has no possible second invocation.
    singleUseRoot(): boolean;
    // Null if the constant is no truth value, or if both edges stay open for verification, as within a required operand.
    truth(constant: ConstantId): boolean | null;
    index(constant: ConstantId): uint32 | null;
    // Whether this is the body of a `@finish` method, or of a `@drop` method.
    terminal(): boolean;
    hook(): boolean;
    // The whole declaration of the function.
    routine(): Span;
    // The closed Library(Error) used for an escaping failure.
    errorType(): TypeId;
    constantType(id: ConstantId): TypeId;
    // Whether the body waits, and whether it gives a sequence.
    form(): BodyForm;
    isNever(type: TypeId): boolean;
    isAbsence(type: TypeId): boolean;
    // The value delivered by a task. A sequence has no stored task result.
    taskResult(type: TypeId): TypeId | null;
    // Whether an external function or an operation of the language can replace the whole of what the input refers to, and
    // whether it keeps the input.
    replaces(target: Target, input: uint32): boolean;
    // A launch hands its job to the enclosing group until the body returns.
    launches(target: Target): boolean;
    keeps(target: Target, input: uint32): boolean;
    // Whether an external operation can fail, and whether any thread can run it.
    mayFail(external: ExternalId): boolean;
    executionMayFail(external: ExternalId): boolean;
    closeMayFail(external: ExternalId): boolean;
    externalName(external: ExternalId): string;
    independent(external: ExternalId): boolean;
    // A function or interface without Send can enter from this operation.
    supplies(external: ExternalId): boolean;
    // The methods behind a class given as an interface.
    methods(delivery: DeliveryId): IdList<InstanceKey>;
    // The function that a constant is. Null for any other constant.
    supplied(constant: ConstantId): InstanceId | ExternalId | null;
    duty(type: TypeId): Duty;
    // The name of the class that somebody has to finish in a value of the type. Null if there is none, or if only the
    // instance knows it.
    obliged(type: TypeId): Span | null;
    // Whether the call puts its inputs into new shared storage.
    stores(target: Target): boolean;
    // Whether the release of a value can fail, because it owns a task, a sequence, a function or an interface value.
    unreliable(type: TypeId): boolean;
    // A standalone producer whose only end obligation is its close.
    delayed(type: TypeId): boolean;
    waitsAtEnd(type: TypeId, closing: boolean): boolean;
    // Only an instance knows the answer.
    doubtful(type: TypeId): boolean;
    // Whether it owns a function or an interface value. Nobody knows what the release of that runs.
    conceals(type: TypeId): boolean;
    // The cleanup methods that the release runs.
    hooks(type: TypeId): IdList<InstanceKey>;
    excludesSuspension(type: TypeId): boolean;
    // The fields of a class. Other types have none.
    noSource(type: TypeId, position: uint32): boolean;
    fieldCount(type: TypeId): uint32;
    field(type: TypeId, position: uint32): Field;
    // The type of what is inside of a list, a map or a set. Null for any other type.
    element(type: TypeId): TypeId | null;
    // The same, and that of an array and a slice.
    inside(type: TypeId): TypeId | null;
    // The type is a slice. The numbers of its elements are not those of its source.
    partial(type: TypeId): boolean;
    // The arms of a union. Other types have none.
    armCount(type: TypeId): uint32;
    arm(type: TypeId, position: uint32): TypeId;
    // The loans in a value of the type, and the fields on the way to each one.
    loanCount(type: TypeId): uint32;
    loan(type: TypeId, position: uint32): LoanPosition;
    loanField(type: TypeId, position: uint32, depth: uint32): uint32;
    // Whether only an instance knows which loans a caller has put into a value of the type.
    openLoans(type: TypeId): boolean;
    // Whether what is in a value of the type can be there after every loan: an object with identity, shared storage.
    lasting(type: TypeId): boolean;
    // Whether a loan of the type `seen` can refer to a place of the type `place`, and where such places are in a value of
    // the type `outer`. The type of the loan is null if it is not known.
    fits(place: TypeId, seen: TypeId): boolean;
    placing(outer: TypeId, seen: TypeId | null): Placing;
    // The inputs of a function type, and the parameter of a body. Null for an input left out of an arrow.
    inputCount(type: TypeId): uint32;
    input(type: TypeId, position: uint32): Input;
    parameter(body: BodyId | ExternalId, position: uint32): Span | null;
    // The name of a declared function.
    named(body: InstanceId): Span;
    // Whether a call that does not name its body can come back. `callee` is the type of a function value or of an interface.
    returns(target: Target, callee: TypeId | null): boolean;
    // The origins that the target of a call declares, or only the type of a function value.
    promiseCount(target: Target | null, callee: TypeId | null): uint32;
    promise(target: Target | null, callee: TypeId | null, position: uint32): OriginPromise;
    // Those of this body.
    ownPromiseCount(): uint32;
    ownPromise(position: uint32): OriginPromise;
}

// The request owner supplies settled answers. Coverage is checked against
// the incoming structural edges, including each distinct matching caller.
export interface ComparisonAnswers {
    count(): uint32;
    pointAt(index: uint32): uint32;
    accounts(index: uint32, edge: uint32): boolean;
    settledAt(index: uint32): boolean;
    complete(): boolean;
}

export function verifyComparisons(points: Points, answers: ComparisonAnswers): void {
    if (!answers.complete()) {
        throw new Error("Incomplete comparison evidence");
    }
    for (let i: uint32 = 0; i < answers.count(); i += 1) {
        if (!answers.settledAt(i)) {
            throw new Error("Unsettled comparison");
        }
        const point = answers.pointAt(i);
        if (point >= points.count()) {
            throw new Error("Comparison without a structural point");
        }
        const count = points.incoming(point);
        if (count === 0) {
            throw new Error("Comparison without an entry or predecessor");
        }
        for (let j: uint32 = 0; j < count; j += 1) {
            const edge = points.predecessor(point, j);
            if (points.to(edge) !== point || !answers.accounts(i, edge)) {
                throw new Error("Missing comparison predecessor");
            }
        }
    }
}
