import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { BuiltInTarget, EvaluationTarget, RequirementTarget, type Target, ValueTarget } from "../core/call.js";
import { AbsentConstant, CallableConstant, type Constant, type ConstantId, ScalarConstant, StaticConstant, TextConstant } from "../core/constant.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Operand, Taken } from "../core/place.js";
import type { Run } from "../core/run.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import type { Types } from "../types/formation.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";

// A body uses contiguous constants. Only their offset changes. Calls and types may coalesce.
export class Relocation {
    types: PairIndex;
    targets: PairIndex;
    matches: PairIndex;
    private safe: PairIndex;
    private readonly source: Run<Constant>;
    private readonly first: uint32;

    constructor(source: Run<Constant>, first: uint32) {
        this.source = source;
        this.first = first;
        this.types = new PairIndex();
        this.targets = new PairIndex();
        this.matches = new PairIndex();
        this.safe = new PairIndex();
    }

    prove(this: mut<Relocation>, position: uint32): void { this.safe.insert(position, 0, 0); }
    fails(position: uint32, possible: boolean): boolean { return possible && this.safe.lookup(position, 0) === null; }

    type(id: TypeId): TypeId {
        const result = this.types.lookup(id.position, 0);
        if (result === null) throw new Error("Missing type projection");
        return new Id<TypeRow>(result);
    }

    private instance(id: InstanceId): InstanceId {
        const result = this.targets.lookup(id.position, 0);
        if (result === null) throw new Error("Missing application projection");
        return new Id<InstanceKey>(result);
    }

    private constant(id: ConstantId): ConstantId {
        if (id.position < this.source.first || id.position - this.source.first >= this.source.count) {
            throw new Error("Constant outside template");
        }
        return new Id<Constant>(this.first + (id.position - this.source.first));
    }

    taken(value: Taken): Taken { return is<Id<Constant>>(value) ? this.constant(value) : value; }
    operand(value: Operand): Operand { return is<Id<Constant>>(value) ? this.constant(value) : value; }

    target(target: Target): Target {
        if (is<Id<InstanceKey>>(target)) return this.instance(target);
        if (is<BuiltInTarget>(target)) return new BuiltInTarget(target.operation, this.type(target.type));
        if (is<ValueTarget>(target)) return new ValueTarget(this.taken(target.callee));
        if (is<RequirementTarget>(target) || is<EvaluationTarget>(target)) throw new Error("Unresolved open call");
        return target;
    }

    value(types: Types, row: Constant): Constant {
        if (is<StaticConstant>(row)) {
            const term = this.type(row.term);
            const type = this.type(row.type);
            const domain = types.staticDomain(term);
            if (domain === null || !domain.same(type) || types.open(term)) throw new Error("Unresolved static operand");
            return new ScalarConstant(type, types.staticValue(term));
        }
        if (is<TextConstant>(row)) return row;
        if (is<ScalarConstant>(row)) return new ScalarConstant(this.type(row.type), row.value);
        if (is<AbsentConstant>(row)) return new AbsentConstant(this.type(row.type));
        if (is<CallableConstant>(row)) {
            const target = row.target;
            return new CallableConstant(this.type(row.type), is<Id<InstanceKey>>(target) ? this.instance(target) : target);
        }
        throw new Error("Aggregate constant requires an evaluation result");
    }
}
