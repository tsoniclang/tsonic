import { Id } from "../base/id.js";
import { InputIssue } from "../diagnostics/input.js";
import { type Problems } from "../diagnostics/admission.js";
import type { ModuleId, ModuleKey } from "../source/project.js";
import { move, type mut, type uint32 } from "../platform/core.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { AdmittedProject } from "../source/catalog.js";

export function lookupModule(input: AdmittedProject, root: ModuleKey): ModuleId | null {
    let first: uint32 = 0;
    let end = input.count();
    while (first < end) {
        const width = end - first;
        const middle = first + (width - width % 2) / 2;
        const comparison = input.keyAt(middle).compare(root);
        if (comparison === 0) return new Id<ModuleKey>(middle);
        if (comparison < 0) first = middle + 1;
        else end = middle;
    }
    return null;
}

export function selectRoots(input: AdmittedProject, issues: mut<Problems>): Uint32Vector | null {
    if (issues.stopped()) return null;
    let seen = new Uint32Vector(input.count());
    for (let position: uint32 = 0; position < input.count(); position += 1) seen.append(0);
    for (let position: uint32 = 0; position < input.rootCount(); position += 1) {
        const key = input.rootAt(position);
        const id = lookupModule(input, key);
        if (id === null) return issues.invalid(InputIssue.missing(key));
        if (seen.at(id.position) !== 0) return issues.invalid(InputIssue.repeatedRoot(key));
        seen.replace(id.position, position + 1);
    }
    return move(seen);
}
