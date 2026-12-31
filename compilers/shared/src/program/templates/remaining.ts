import { chargeDependency } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { bodyOf } from "../../names/bindings/locals.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { Intact } from "../rows/intact.js";
import type { Sources } from "./sources.js";
import { Needs } from "./needs.js";
import { check } from "../applications/translation.js";

// The project is refused already. A body that mentions only intact declarations still gets its type findings.
function checkRemaining(bindings: Bindings, tasks: mut<HeaderTasks>, sources: Sources, reports: mut<Reports>): void {
    let intact: Intact | null = null;
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        const definition = bindings.definition(id);
        const body = bodyOf(bindings.syntax(), definition);
        if (body === null || sources.finished(id)) {
            continue;
        }
        if (intact === null) {
            intact = Intact.after(bindings, tasks, reports);
            if (reports.stopped()) {
                return;
            }
        }
        if (!intact.body(id)) {
            continue;
        }
        const end = bindings.extent(id);
        if (!reports.admitWork(chargeDependency, end - body.position, bindings.syntax().span(definition))) {
            return;
        }
        let needs = new Needs(id);
        needs.scan(bindings, tasks, body.position, end);
        needs.refuse(tasks);
        let headers = tasks.view();
        if (!headers.hasBody(bindings, id)) {
            continue;
        }
        check(bindings, headers, id, reports);
        if (reports.stopped()) {
            return;
        }
    }
}

// What is left to check in a refused project. The types that were waiting come first, so that a body with one of these findings is
// not checked again.
export function checkRefused(
    bindings: Bindings,
    tasks: mut<HeaderTasks>,
    sources: Sources,
    reports: mut<Reports>,
): void {
    let before = tasks.view();
    if (!before.finishRequirements(reports)) {
        return;
    }
    checkRemaining(bindings, tasks, sources, reports);
    if (reports.stopped()) {
        return;
    }
    let headers = tasks.view();
    if (headers.finishRequirements(reports)) {
        headers.contained(bindings, reports);
    }
}
