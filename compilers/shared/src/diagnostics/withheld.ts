import type { mut, uint32 } from "../platform/core.js";
import { createList, type List, popRow, rowCount } from "../platform/list.js";
import type { Finding } from "./finding.js";
import type { Reports } from "./reports.js";

// The findings of a check that is made once. A trial drops what is found in it, and nobody would find it again.
export class Withheld {
    private findings: List<Finding>;

    constructor() {
        this.findings = createList<Finding>();
    }

    none(): boolean {
        return rowCount(this.findings) === 0;
    }

    // At the end of a check that began with `before` findings. In a trial its findings are kept here. Outside of one, all that
    // are kept are reported. False if the work is refused.
    settle(this: mut<Withheld>, before: uint32, reports: mut<Reports>): boolean {
        if (reports.trying()) {
            reports.withdraw(before, this.findings);
            return true;
        }
        while (rowCount(this.findings) !== 0) {
            if (!reports.report(popRow(this.findings))) {
                return false;
            }
        }
        return true;
    }
}
