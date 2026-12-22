import { issueLOOP01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { mut } from "../platform/core.js";
import type { Span } from "../source/span.js";
import { exitBreak, type LoopExit } from "../syntax/leaves.js";
import { Break, Continue } from "./statements.js";

// A branch shares the surrounding loop's exits. A nested loop gets its own pair.
export class Reach {
    active: boolean;
    private readonly inLoop: boolean;
    private breaks: boolean;
    private continues: boolean;

    constructor(active: boolean, inLoop: boolean) {
        this.active = active;
        this.inLoop = inLoop;
        this.breaks = false;
        this.continues = false;
    }

    jump(this: mut<Reach>, exit: LoopExit, site: Span, reports: mut<Reports>): Break | Continue {
        const breaking = exit.same(exitBreak);
        if (!this.inLoop) reports.report(Finding.plain(issueLOOP01, site, null));
        if (this.active) {
            if (breaking) this.breaks = true;
            else this.continues = true;
        }
        this.active = false;
        if (breaking) return new Break();
        return new Continue();
    }

    step(this: mut<Reach>): void {
        this.active = this.active || this.continues;
    }

    // Either the test may have failed on entry or a reachable break escaped this loop.
    exits(maySkip: boolean): boolean {
        return maySkip || this.breaks;
    }
}
