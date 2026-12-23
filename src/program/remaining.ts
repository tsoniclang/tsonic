import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import type { mut, uint32 } from "../platform/core.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { Intact } from "./intact.js";
import { check, written } from "./translation.js";

// The project is refused already. A body that mentions only intact declarations still gets its type findings.
export function checkRemaining(bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): void {
    const intact = Intact.after(bindings, tasks, reports);
    if (reports.stopped()) return;
    let headers = tasks.unfinished();
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        if (!intact.body(id) || !written(bindings, headers, id)) continue;
        check(bindings, headers, id, reports);
        if (reports.stopped()) return;
    }
}
