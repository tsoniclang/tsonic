import type { BodyBuilder } from "../check/contexts.js";
import type { TrailMark } from "../diagnostics/trail.js";
import type { Reports } from "../diagnostics/reports.js";
import type { mut, uint32 } from "../platform/core.js";
import type { List } from "../platform/list.js";
import { Temporary } from "./operands.js";
import { Calls } from "./slots.js";
import { Steps } from "./release.js";
import type { Fact } from "./facts.js";

export class Evaluation {
    stack: Steps;
    trail: TrailMark | null;
    calls: Calls;
    temporaries: List<Temporary> | null;
    result: Fact | null;

    constructor() {
        this.stack = new Steps();
        this.trail = null;
        this.calls = new Calls();
        this.temporaries = null;
        this.result = null;
    }

    suspend(this: mut<Evaluation>, resumable: boolean, builder: BodyBuilder, reports: mut<Reports>): null {
        if (resumable && builder.preparation.pending()) {
            this.trail = reports.suspendEvaluation(this.depth());
        }
        return null;
    }

    depth(): uint32 { return this.stack.depth(); }
}
