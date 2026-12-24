import { chargeDependency } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { bodyOf } from "../names/locals.js";
import type { Bindings } from "../names/scopes.js";
import type { mut, uint32 } from "../platform/core.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { Intact } from "./intact.js";
import { Needs } from "./needs.js";
import { check } from "./translation.js";

// The project is refused already. A body that mentions only intact declarations still gets its type findings.
export function checkRemaining(bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): void {
    const intact = Intact.after(bindings, tasks, reports);
    if (reports.stopped()) return;
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        const definition = bindings.definition(id);
        const body = bodyOf(bindings.syntax(), definition);
        if (body === null || !intact.body(id)) continue;
        const end = bindings.extent(id);
        if (!reports.admitWork(chargeDependency, end - body.position, bindings.syntax().span(definition))) return;
        let needs = new Needs(id);
        needs.scan(bindings, tasks, body.position, end);
        needs.refuse(tasks);
        let headers = tasks.view();
        if (!headers.hasBody(bindings, id)) continue;
        check(bindings, headers, id, reports);
        if (reports.stopped()) return;
    }
}
