import { Id } from "../../src/base/id.js";
import type { Body } from "../../src/core/body.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../src/core/constant.js";
import type { InstanceKey } from "../../src/core/key.js";
import type { Field } from "../../src/core/layout.js";
import type { OperationRow } from "../../src/core/operation.js";
import type { Origin } from "../../src/core/origin.js";
import type { Verified } from "../../src/core/verified.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { type borrow, Error, is, move, type owned, type uint32 } from "../../src/platform/core.js";
import type { ProgramRows } from "../../src/program/program.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { ModuleKey } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import type { TypeId } from "../../src/types/type-rows.js";
import { solve, Summaries } from "../../src/verify/effects.js";
import { type Duty, dutyNothing, dutyPlain, dutyRelease, type Evidence } from "../../src/verify/evidence.js";
import { verify } from "../../src/verify/verify.js";

class Answers implements Evidence {
    private readonly rows: borrow<ProgramRows, rows>;

    constructor(rows: ProgramRows) { this.rows = rows; }

    span(origin: Origin): Span { return new Span(new ModuleKey("app", "a"), origin.node.position, origin.node.position); }
    truth(constant: ConstantId): boolean {
        const row: Constant = this.rows.constants.at(constant);
        return is<ScalarConstant>(row) && row.value.bits.low === 1;
    }
    terminal(): boolean { return false; }

    // Only a class has storage that has to be given back here. The type of everything else with an owner has a cleanup.
    duty(type: TypeId): Duty {
        if (this.rows.cleanup(type) !== null) return dutyRelease;
        return this.rows.classLayout(type) === null ? dutyNothing : dutyPlain;
    }
    fieldCount(type: TypeId): uint32 {
        const layout = this.rows.classLayout(type);
        return layout === null ? 0 : layout.fields.count;
    }
    field(type: TypeId, position: uint32): Field {
        const layout = this.rows.classLayout(type);
        if (layout === null) throw new Error("The type has no fields");
        return this.rows.fields.at(this.rows.pool.at(layout.fields, position));
    }
}

// Whether something in the body can fail.
function failing(code: Verified): boolean {
    for (let position: uint32 = 0; position < code.facts.operations.count(); position += 1) {
        if (code.facts.operations.at(new Id<OperationRow>(position)).fails) return true;
    }
    return false;
}

// The facts that verify finds. A function can call one that is written later. Such a call may fail.
export function checked(body: owned<Body>, rows: ProgramRows): Verified {
    const most: uint32 = 0xffff_ffff;
    const limits = new ProjectLimits(new SourceLimits(most, most, most, most), new AnalysisLimits(128, most, most),
        new EvaluationLimits(most, most, most));
    let reports = new Reports(limits, new Counter(budgetWork, most));
    let summaries = new Summaries();
    const known = rows.instances.count();
    for (let instance: uint32 = 0; instance < known + 64; instance += 1) {
        summaries.declare(true);
        if (instance >= known || failing(rows.instances.at(new Id<InstanceKey>(instance)).code)) summaries.effects.fail(new Id<InstanceKey>(instance));
    }
    const verified = verify(move(body), solve(move(summaries)), new Answers(rows), reports);
    if (verified === null) throw new Error("The body is refused");
    return move(verified);
}
