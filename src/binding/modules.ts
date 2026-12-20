import { InputIssue, type Problems } from "../model/admission.js";
import { ModuleId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import type { AdmittedProject } from "../project/input.js";

export function selectRoot(input: AdmittedProject, issues: mut<Problems>): ModuleId | null {
    if (issues.stopped()) return null;
    const root = input.root();
    let first: uint32 = 0;
    let end = input.count();
    while (first < end) {
        const width = end - first;
        const middle = first + (width - width % 2) / 2;
        const comparison = input.keyAt(middle).compare(root);
        if (comparison === 0) return new ModuleId(middle);
        if (comparison < 0) first = middle + 1;
        else end = middle;
    }
    return issues.invalid(InputIssue.missing(root));
}
