import { Id } from "../../src/base/id.js";
import type { Arena } from "../../src/base/arena.js";
import type { Body } from "../../src/core/body.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../src/core/constant.js";
import type { InstanceKey } from "../../src/core/key.js";
import type { Origin } from "../../src/core/origin.js";
import type { Verified } from "../../src/core/verified.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { type borrow, Error, is, move, type owned, type uint32 } from "../../src/platform/core.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { ModuleKey } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import { solve, Summaries } from "../../src/verify/effects.js";
import type { Evidence } from "../../src/verify/evidence.js";
import { verify } from "../../src/verify/verify.js";

class Answers implements Evidence {
    private readonly constants: borrow<Arena<Constant>, constants>;

    constructor(constants: Arena<Constant>) { this.constants = constants; }

    span(origin: Origin): Span { return new Span(new ModuleKey("app", "a"), origin.node.position, origin.node.position); }
    truth(constant: ConstantId): boolean {
        const row: Constant = this.constants.at(constant);
        return is<ScalarConstant>(row) && row.value.bits.low === 1;
    }
}

// The facts that verify finds. Functions can call each other before all are written, so every call may fail.
export function checked(body: owned<Body>, constants: Arena<Constant>): Verified {
    const most: uint32 = 0xffff_ffff;
    const limits = new ProjectLimits(new SourceLimits(most, most, most, most), new AnalysisLimits(128, most, most),
        new EvaluationLimits(most, most, most));
    let reports = new Reports(limits, new Counter(budgetWork, most));
    let summaries = new Summaries();
    for (let instance: uint32 = 0; instance < 64; instance += 1) {
        summaries.declare(true);
        summaries.effects.fail(new Id<InstanceKey>(instance));
    }
    const verified = verify(move(body), solve(move(summaries)), new Answers(constants), reports);
    if (verified === null) throw new Error("The body is refused");
    return move(verified);
}
