import { issueLOOP01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { exitBreak, type LoopExit } from "../syntax/leaves.js";
import type { Types } from "../types/formation.js";
import { exits, type Exits, type Narrowing } from "./narrowing.js";
import { Break, Continue } from "./statements.js";

class Destinations {
    readonly entry: boolean;
    breaks: Exits;
    continues: Exits;

    constructor(active: boolean, mark: uint32) {
        this.entry = active;
        this.breaks = exits(mark);
        this.continues = exits(mark);
    }
}

// A provisional loop round has its own destinations. None of its exits survive a retry.
export class Reach {
    active: boolean;
    private frames: List<Destinations>;

    constructor() {
        this.active = true;
        this.frames = createList<Destinations>();
    }

    open(this: mut<Reach>, mark: uint32): void {
        appendRow(this.frames, new Destinations(this.active, mark));
    }

    leave(this: mut<Reach>): void { this.active = false; }

    jump(this: mut<Reach>, exit: LoopExit, flow: mut<Narrowing>, types: mut<Types>, site: Span,
        reports: mut<Reports>): Break | Continue {
        const breaking = exit.same(exitBreak);
        const count = rowCount(this.frames);
        if (count === 0) reports.report(Finding.plain(issueLOOP01, site, null));
        else if (this.active) {
            let loop = editRow(this.frames, count - 1);
            if (breaking) flow.collect(loop.breaks, types, site, reports);
            else flow.collect(loop.continues, types, site, reports);
        }
        this.leave();
        if (breaking) return new Break();
        return new Continue();
    }

    finish(this: mut<Reach>, flow: mut<Narrowing>, types: mut<Types>, site: Span, reports: mut<Reports>): void {
        const last = rowCount(this.frames) - 1;
        flow.collect(editRow(this.frames, last).breaks, types, site, reports);
    }

    step(this: mut<Reach>, flow: mut<Narrowing>, types: mut<Types>, site: Span, reports: mut<Reports>): void {
        const last = rowCount(this.frames) - 1;
        let loop = editRow(this.frames, last);
        if (this.active) flow.collect(loop.continues, types, site, reports);
        this.active = loop.continues.resume(flow.facts);
    }

    close(this: mut<Reach>, flow: mut<Narrowing>, retry: boolean): void {
        const loop = popRow(this.frames);
        this.active = retry ? loop.entry : loop.breaks.resume(flow.facts);
    }
}
