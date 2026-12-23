import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { Body, BodyRows } from "../core/body.js";
import { ArrayBuild, ArrayFill, Begin, InterfaceBuild, Widen } from "../core/build.js";
import { BuiltInTarget, Call, EvaluationTarget, RequirementTarget } from "../core/call.js";
import { Test } from "../core/compute.js";
import { AbsentConstant, CallableConstant, type Constant, ScalarConstant, StaticConstant, TextConstant, PatternConstant } from "../core/constant.js";
import { type DeliveryKey, type ExternalId, ExternalKey, type InstanceId, InstanceKey } from "../core/key.js";
import type { Operation, OperationRow } from "../core/operation.js";
import { type MemberField, type Place, type Step, stepType } from "../core/place.js";
import type { Run } from "../core/run.js";
import type { Slot } from "../core/slot.js";
import type { Verified } from "../core/verified.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";

// Only ids used by this body need translation, even in a mutually recursive group.
export class References {
    types: IdList<TypeRow>;
    calls: IdList<InstanceKey>;
    externals: IdList<ExternalKey>;
    deliveries: IdList<DeliveryKey>;
    evaluations: List<EvaluationTarget>;
    requirements: List<RequirementTarget>;

    constructor() {
        this.types = new IdList<TypeRow>();
        this.calls = new IdList<InstanceKey>();
        this.externals = new IdList<ExternalKey>();
        this.deliveries = new IdList<DeliveryKey>();
        this.evaluations = createList<EvaluationTarget>();
        this.requirements = createList<RequirementTarget>();
    }

    private operation(this: mut<References>, rows: BodyRows, op: Operation): void {
        if (is<Call>(op)) {
            const target = op.target;
            if (is<Id<InstanceKey>>(target)) this.calls.append(target);
            else if (is<Id<ExternalKey>>(target)) this.externals.append(target);
            else if (is<BuiltInTarget>(target)) this.types.append(target.type);
            else if (is<RequirementTarget>(target)) appendRow(this.requirements, target);
            else if (is<EvaluationTarget>(target)) appendRow(this.evaluations, target);
        } else if (is<Test>(op)) {
            for (let i: uint32 = 0; i < op.arms.count; i += 1) this.types.append(rows.pool.at(op.arms, i));
            const shape = op.shape;
            if (shape !== null) this.types.append(shape);
        } else if (is<Begin>(op)) this.types.append(op.type);
        else if (is<ArrayFill>(op)) this.types.append(op.type);
        else if (is<ArrayBuild>(op)) this.types.append(op.type);
        else if (is<Widen>(op)) {
            this.types.append(op.from);
            this.types.append(op.to);
        } else if (is<InterfaceBuild>(op)) this.deliveries.append(op.delivery);
    }

    collect(this: mut<References>, body: Body): void {
        const rows: borrow<BodyRows> = body.rows;
        // A body that never returns has no slot of its result type.
        const result = body.result;
        if (result !== null) this.types.append(result.type);
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) this.types.append(rows.slots.at(new Id<Slot>(i)).type);
        for (let i: uint32 = 0; i < rows.steps.count(); i += 1) this.types.append(stepType(rows.steps.at(new Id<Step>(i))));
        for (let i: uint32 = 0; i < rows.members.count(); i += 1) this.types.append(rows.members.at(new Id<MemberField>(i)).member);
        for (let i: uint32 = 0; i < rows.places.count(); i += 1) this.types.append(rows.places.at(new Id<Place>(i)).type);
        for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
            this.operation(rows, rows.operations.at(new Id<OperationRow>(i)).operation);
        }
    }

    named(this: mut<References>, constants: Arena<Constant>, run: Run<Constant>): void {
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const row = constants.at(new Id<Constant>(run.first + i));
            if (is<StaticConstant>(row)) {
                this.types.append(row.type);
                this.types.append(row.term);
            } else if (is<ScalarConstant>(row)) this.types.append(row.type);
            else if (is<PatternConstant>(row)) this.types.append(row.type);
            else if (is<AbsentConstant>(row)) this.types.append(row.type);
            else if (is<CallableConstant>(row)) {
                this.types.append(row.type);
                const target = row.target;
                if (is<Id<InstanceKey>>(target)) this.calls.append(target);
                else this.externals.append(target);
            } else if (!is<TextConstant>(row)) throw new Error("Aggregate constant requires an evaluation result");
        }
    }
}

// The verified bodies of a function and of its arrows. Verification takes them from the end, so the last one comes first.
export class GroupCode {
    private codes: List<Verified>;

    constructor(codes: owned<List<Verified>>) { this.codes = move(codes); }

    count(): uint32 { return rowCount(this.codes); }
    at(position: uint32): borrow<Verified, this> { return rowAt(this.codes, this.count() - 1 - position); }

    // The function first, then each arrow.
    take(this: mut<GroupCode>): Verified { return popRow(this.codes); }
}

// A declared function as a value of a function type.
export class Conversion implements ImplicitlyCopyable {
    readonly target: InstanceId | ExternalId;
    readonly type: TypeId;
    readonly site: Span;

    constructor(target: InstanceId | ExternalId, type: TypeId, site: Span) {
        this.target = target;
        this.type = type;
        this.site = site;
    }
}

// The closures and the constants of a group in the graph of the templates.
export class Range implements ImplicitlyCopyable {
    readonly closures: uint32;
    readonly constants: Run<Constant>;
    readonly conversions: Run<Conversion>;

    constructor(closures: uint32, constants: Run<Constant>, conversions: Run<Conversion>) {
        this.closures = closures;
        this.constants = constants;
        this.conversions = conversions;
    }
}

export class Template {
    readonly code: GroupCode;
    readonly range: Range;
    readonly references: References;

    constructor(code: owned<GroupCode>, constants: Arena<Constant>, range: Range) {
        let references = new References();
        for (let i: uint32 = 0; i < code.count(); i += 1) references.collect(code.at(i).body);
        references.named(constants, range.constants);
        this.references = move(references);
        this.code = move(code);
        this.range = range;
    }
}
