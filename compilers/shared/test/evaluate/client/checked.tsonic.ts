import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import type { Body } from "../../../src/core/bodies/body.js";
import type { Target } from "../../../src/core/operations/call.js";
import { type Constant, type ConstantId, ScalarConstant, storedType } from "../../../src/core/storage/constant.js";
import { type BodyForm, ordinaryForm } from "../../../src/core/bodies/function.js";
import type {
    BodyId,
    ClosureKey,
    DeliveryId,
    ExternalId,
    InstanceId,
    InstanceKey,
} from "../../../src/core/storage/key.js";
import type { Field } from "../../../src/core/storage/layout.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { Origin } from "../../../src/core/storage/origin.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { Counter } from "../../../src/diagnostics/counter.js";
import { budgetWork } from "../../../src/diagnostics/dimensions.js";
import { Reports } from "../../../src/diagnostics/reports.js";
import { type borrow, Error, is, move, type owned, type uint32 } from "../../../src/platform/core.js";
import type { ProgramRows } from "../../../src/program/rows/program.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../../src/source/limits.js";
import { ModuleKey } from "../../../src/source/project.js";
import { Span } from "../../../src/source/span.js";
import { grows, insideAt, kindBlock, kindString } from "../../../src/types/domains/domains.js";
import type { Types } from "../../../src/types/formation/formation.js";
import type { Input, TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";
import { Effects, Escaped } from "../../../src/verify/effects/effects.js";
import {
    type Duty,
    dutyNothing,
    dutyPlain,
    dutyRelease,
    type Evidence,
    type LoanPosition,
    type OriginPromise,
    Placing,
    PlacingPath,
} from "../../../src/verify/state/evidence.js";
import { Handover } from "../../../src/verify/releases/handover.js";
import { Demands, instanceOwner } from "../../../src/verify/places/demands.js";
import { Threads } from "../../../src/verify/obligations/threads.js";
import { verify } from "../../../src/verify/checks/verify.js";

class Answers implements Evidence {
    private readonly rows: borrow<ProgramRows, rows>;

    // Only a program has function types.
    private readonly types: borrow<Types | null, types>;

    constructor(rows: ProgramRows, types: Types | null) {
        this.rows = rows;
        this.types = types;
    }

    span(origin: Origin): Span {
        return new Span(new ModuleKey("app", "a", 0), origin.node.position, origin.node.position);
    }
    singleUseRoot(): boolean {
        return false;
    }

    constantType(id: ConstantId): TypeId {
        const type = storedType(this.rows.constants.at(id));
        if (type !== null) {
            return type;
        }
        if (this.types === null) {
            throw new Error("A text constant needs the string type");
        }
        return this.types.existingPrimitive(kindString);
    }

    truth(constant: ConstantId): boolean | null {
        const row: Constant = this.rows.constants.at(constant);
        return is<ScalarConstant>(row) ? row.value.booleanValue() : null;
    }
    index(constant: ConstantId): uint32 | null {
        const row: Constant = this.rows.constants.at(constant);
        if (!is<ScalarConstant>(row)) {
            throw new Error("The index is not a number");
        }
        return row.value.bits.word3;
    }
    filled(origin: Origin): Span {
        return this.span(origin);
    }
    place(origin: Origin): Span {
        return this.span(origin);
    }
    root(origin: Origin): Span {
        return this.span(origin);
    }
    member(origin: Origin, depth: uint32): Span {
        return this.span(origin);
    }
    method(origin: Origin): Span | null {
        return null;
    }
    declaration(name: Origin): Span {
        return this.span(name);
    }
    terminal(): boolean {
        return false;
    }
    hook(): boolean {
        return false;
    }
    routine(): Span {
        throw new Error("The body has no declaration");
    }
    replaces(target: Target, input: uint32): boolean {
        return false;
    }
    // Nothing here waits, and no release can fail as far as these bodies are checked.
    launches(target: Target): boolean {
        return false;
    }
    keeps(target: Target, input: uint32): boolean {
        return false;
    }
    form(): BodyForm {
        return ordinaryForm;
    }
    isNever(type: TypeId): boolean {
        return false;
    }
    isAbsence(type: TypeId): boolean {
        return false;
    }
    taskResult(type: TypeId): TypeId | null {
        return null;
    }
    mayFail(external: ExternalId): boolean {
        return (
            external.position >= this.rows.externals.count() || this.rows.externals.at(external).rules.effects.mayFail
        );
    }
    executionMayFail(external: ExternalId): boolean {
        return false;
    }
    closeMayFail(external: ExternalId): boolean {
        return false;
    }
    externalName(external: ExternalId): string {
        return "operation";
    }
    independent(external: ExternalId): boolean {
        return true;
    }
    supplies(external: ExternalId): boolean {
        return false;
    }
    methods(delivery: DeliveryId): IdList<InstanceKey> {
        return new IdList<InstanceKey>();
    }
    supplied(constant: ConstantId): InstanceId | ExternalId | null {
        return null;
    }
    obliged(type: TypeId): Span | null {
        return null;
    }
    stores(target: Target): boolean {
        return false;
    }
    errorType(): TypeId {
        return new Id<TypeRow>(0);
    }
    waitsAtEnd(type: TypeId, closing: boolean): boolean {
        return false;
    }
    delayed(type: TypeId): boolean {
        return false;
    }
    unreliable(type: TypeId): boolean {
        return false;
    }
    doubtful(type: TypeId): boolean {
        return false;
    }
    conceals(type: TypeId): boolean {
        return false;
    }
    hooks(type: TypeId): IdList<InstanceKey> {
        return new IdList<InstanceKey>();
    }
    excludesSuspension(type: TypeId): boolean {
        return false;
    }

    // The objects of a test hold loans of one list, and all write to it. The source language refuses that, so these loans
    // are not named here.
    loanCount(type: TypeId): uint32 {
        return 0;
    }
    openLoans(type: TypeId): boolean {
        return false;
    }
    loan(type: TypeId, position: uint32): LoanPosition {
        throw new Error("The type has no loans");
    }
    loanField(type: TypeId, position: uint32, depth: uint32): uint32 {
        throw new Error("The type has no loans");
    }
    promiseCount(target: Target | null, callee: TypeId | null): uint32 {
        return 0;
    }
    promise(target: Target | null, callee: TypeId | null, position: uint32): OriginPromise {
        throw new Error("The call has no origins");
    }
    lasting(type: TypeId): boolean {
        return false;
    }
    fits(place: TypeId, seen: TypeId): boolean {
        return true;
    }
    // Without loans in a value nobody asks for the places in it.
    placing(outer: TypeId, seen: TypeId | null): Placing {
        return new Placing(true, true, true, new PlacingPath(true, false), 1);
    }
    private known(): borrow<Types, this> {
        const types: borrow<Types | null> = this.types;
        if (types === null) {
            throw new Error("The type is not a function");
        }
        return types;
    }
    inputCount(type: TypeId): uint32 {
        return this.known().parameterCount(type);
    }
    input(type: TypeId, position: uint32): Input {
        return this.known().input(type, position);
    }
    parameter(body: BodyId | ExternalId, position: uint32): Span | null {
        throw new Error("The body has no declaration");
    }
    named(body: InstanceId): Span {
        throw new Error("The body has no declaration");
    }
    returns(target: Target, callee: TypeId | null): boolean {
        return true;
    }
    ownPromiseCount(): uint32 {
        return 0;
    }
    ownPromise(position: uint32): OriginPromise {
        throw new Error("The body has no origins");
    }

    // Only a class has storage that has to be given back here. The type of everything else with an owner has a cleanup.
    duty(type: TypeId): Duty {
        if (this.rows.cleanup(type) !== null) {
            return dutyRelease;
        }
        return this.rows.classLayout(type) === null ? dutyNothing : dutyPlain;
    }
    element(type: TypeId): TypeId | null {
        const types: borrow<Types | null> = this.types;
        if (types === null) {
            return null;
        }
        const kind = types.kind(type);
        return grows(kind) || kind.same(kindBlock) ? this.inside(type) : null;
    }

    inside(type: TypeId): TypeId | null {
        const types: borrow<Types | null> = this.types;
        if (types === null) {
            return null;
        }
        const at = insideAt(types.kind(type));
        return at === null ? null : types.argument(type, at);
    }
    partial(type: TypeId): boolean {
        return false;
    }
    armCount(type: TypeId): uint32 {
        return 0;
    }
    arm(type: TypeId, position: uint32): TypeId {
        return type;
    }
    noSource(type: TypeId, position: uint32): boolean {
        return false;
    }
    fieldCount(type: TypeId): uint32 {
        const fields = this.rows.fieldsOf(type);
        return fields === null ? 0 : fields.count;
    }
    field(type: TypeId, position: uint32): Field {
        const fields = this.rows.fieldsOf(type);
        if (fields === null) {
            throw new Error("The type has no fields");
        }
        return this.rows.fields.at(this.rows.pool.at(fields, position));
    }
}

// Whether something in the body can fail.
function failing(code: Verified): boolean {
    for (let position: uint32 = 0; position < code.facts.operations.count(); position += 1) {
        if (code.fails(new Id<OperationRow>(position))) {
            return true;
        }
    }
    return false;
}

// The code of a finding, for a test whose body is wrong.
function refusal(reports: Reports): string {
    return reports.latestCode().name;
}

// Reports without a limit.
export function createReports(): Reports {
    const most: uint32 = 0xffff_ffff;
    const limits = new ProjectLimits(
        new SourceLimits(most, most, most, most),
        new AnalysisLimits(128, most, most),
        new EvaluationLimits(most, most, most),
    );
    return new Reports(limits, new Counter(budgetWork, most));
}

// The facts that verify finds. A function can call one that is written later. Such a call may fail.
export function checked(body: owned<Body>, rows: ProgramRows, types: Types | null): Verified {
    let reports = createReports();
    let effects = new Effects(rows.instances.count() + 64);
    const known = rows.instances.count();
    for (let instance: uint32 = 0; instance < known + 64; instance += 1) {
        effects.declare(true, false);
        if (instance >= known || failing(rows.instances.at(new Id<InstanceKey>(instance)).code)) {
            const row = effects.row(new Id<InstanceKey>(instance));
            effects.fail(row, new Escaped(true, true));
        }
    }
    for (let closure: uint32 = 0; closure < rows.closures.count(); closure += 1) {
        effects.declare(true, false);
        const row = effects.row(new Id<ClosureKey>(closure));
        effects.fail(row, new Escaped(true, true));
    }
    let demands = new Demands();
    let threads = new Threads();
    let handover = new Handover(instanceOwner(new Id<InstanceKey>(known)), demands, threads, null);
    const verified = verify(move(body), effects, new Answers(rows, types), handover, reports);
    if (verified === null) {
        throw new Error(refusal(reports));
    }
    return move(verified);
}
