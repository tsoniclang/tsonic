import { issueCONST01, issueCONST02 } from "../../diagnostics/codes.js";
import { chargeDependency } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { circularResult } from "../../signatures/types/results.js";
import { ModuleConstant, Routine } from "../../syntax/nodes/declaration.js";
import { Question } from "../applications/translation.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, move, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import {
    Finished,
    NeedExpression,
    NeedCalculation,
    NeedConstant,
    NeedHeader,
    type Prerequisite,
} from "../../signatures/inputs/inputs.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Initializers } from "./initializers.js";

// The checked body of a function, and everything that it calls.
export class Helper implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;

    constructor(site: NodeId | null, id: DeclarationId) {
        this.site = site;
        this.id = id;
    }
}

// The checked initializer of a module constant, and everything that it can reach.
export class Reach implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;

    constructor(site: NodeId | null, id: DeclarationId) {
        this.site = site;
        this.id = id;
    }
}

// The checked initializer alone. It gives the type of a constant without an annotation.
export class NeedType implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;

    constructor(site: NodeId | null, id: DeclarationId) {
        this.site = site;
        this.id = id;
    }
}

// The value of a module constant in a test.
export class Useful implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly id: DeclarationId;

    constructor(site: NodeId, id: DeclarationId) {
        this.site = site;
        this.id = id;
    }
}

// The result of a function that does not write it. Its body is checked for that.
export class NeedResult implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;
    // Found by the name alone. It orders the bodies, so that a check seldom has to begin again. Only the check itself knows
    // whether the result is needed, so a circle or a failure through such a step says nothing.
    readonly proposed: boolean;

    constructor(site: NodeId | null, id: DeclarationId, proposed: boolean) {
        this.site = site;
        this.id = id;
        this.proposed = proposed;
    }
}

// A type of a value in checked code, with everything that a release of the value can run.
export class Named implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly type: TypeId;

    constructor(site: NodeId, type: TypeId) {
        this.site = site;
        this.type = type;
    }
}

// A concrete claim whose comparison needs a signature before it can select the body.
export class NeedMember implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly head: NodeId;
    readonly required: DeclarationId;

    constructor(site: NodeId, head: NodeId, required: DeclarationId) {
        this.site = site;
        this.head = head;
        this.required = required;
    }
}

export type Step = Prerequisite | Helper | Reach | Named | NeedType | NeedResult | NeedMember | Useful | Question;

// Resume the check with the declaration's header. Only a finished header can ask for an inferred result.
export function signatureNeeded(tasks: HeaderTasks, site: NodeId, id: DeclarationId): NeedHeader | NeedResult {
    const key = tasks.dependency(id);
    if (key !== null && !is<Finished>(tasks.state(key))) {
        return new NeedHeader(site, key);
    }
    return new NeedResult(site, id, false);
}

// A question has no use of its own to show, and a cleanup method that a type needs shows the place of the type.
export function siteOf(step: Step): NodeId | null {
    if (is<NeedConstant>(step)) {
        return step.site;
    }
    if (is<NeedExpression>(step)) {
        return step.site;
    }
    if (is<NeedCalculation>(step)) {
        return step.site;
    }
    if (is<NeedHeader>(step)) {
        return step.site;
    }
    if (is<Helper>(step)) {
        return step.site;
    }
    if (is<Reach>(step)) {
        return step.site;
    }
    if (is<NeedType>(step)) {
        return step.site;
    }
    if (is<NeedResult>(step)) {
        return step.site;
    }
    if (is<Useful>(step)) {
        return step.site;
    }
    return null;
}

// The place of a step that no use asked for.
export function origin(bindings: Bindings, step: Step): Span {
    const syntax = bindings.syntax();
    if (is<Question>(step)) {
        return syntax.span(step.node);
    }
    if (is<Named>(step)) {
        return syntax.span(step.site);
    }
    if (is<NeedMember>(step)) {
        return syntax.span(step.site);
    }
    if (is<Helper>(step)) {
        return syntax.span(bindings.nameNode(step.id));
    }
    if (is<Reach>(step)) {
        return syntax.span(bindings.nameNode(step.id));
    }
    if (is<NeedType>(step)) {
        return syntax.span(bindings.nameNode(step.id));
    }
    if (is<NeedResult>(step)) {
        return syntax.span(bindings.nameNode(step.id));
    }
    throw new Error("Step without a site");
}

// Without this step the check still gives an answer. A step without a site is the request itself.
function optional(step: Step): boolean {
    if (is<Question>(step)) {
        return !step.needed;
    }
    if (is<NeedResult>(step)) {
        return step.proposed;
    }
    return is<Useful>(step) || (is<Reach>(step) && step.site !== null);
}

function constantOf(step: Step): DeclarationId | null {
    if (is<NeedConstant>(step)) {
        return step.constant;
    }
    if (is<Reach>(step)) {
        return step.id;
    }
    if (is<NeedType>(step)) {
        return step.id;
    }
    if (is<Useful>(step)) {
        return step.id;
    }
    return null;
}

// How much a walk had found.
export class Found implements ImplicitlyCopyable {
    readonly constants: uint32;
    readonly helpers: uint32;

    constructor(constants: uint32, helpers: uint32) {
        this.constants = constants;
        this.helpers = helpers;
    }
}

// How much of everything there was when a step began.
export class Marks implements ImplicitlyCopyable {
    readonly active: uint32;
    readonly followed: uint32;
    readonly found: Found;
    readonly walks: uint32;
    readonly sources: uint32;

    constructor(active: uint32, followed: uint32, found: Found, walks: uint32, sources: uint32) {
        this.active = active;
        this.followed = followed;
        this.found = found;
        this.walks = walks;
        this.sources = sources;
    }
}

// A step that has begun. `depth` is its position in the work list.
export class Entry implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly step: Step;
    readonly marks: Marks;

    constructor(depth: uint32, step: Step, marks: Marks) {
        this.depth = depth;
        this.step = step;
        this.marks = marks;
    }
}

// The work list can also have siblings that have not begun.
export class Path {
    private depths: PairIndex;
    private entries: List<Entry>;

    constructor() {
        this.depths = new PairIndex();
        this.entries = createList<Entry>();
    }

    count(): uint32 {
        return rowCount(this.entries);
    }
    at(position: uint32): borrow<Entry, this> {
        return rowAt(this.entries, position);
    }

    top(): Entry {
        if (this.count() === 0) {
            throw new Error("No active step");
        }
        return this.at(this.count() - 1);
    }

    enter(this: mut<Path>, entry: Entry): boolean {
        if (this.depths.insert(entry.depth, 0, 0) !== null) {
            return false;
        }
        appendRow(this.entries, entry);
        return true;
    }

    leave(this: mut<Path>): void {
        this.depths.pop();
        popRow(this.entries);
    }

    // The position after the innermost step that asks for this constant.
    after(id: DeclarationId): uint32 | null {
        for (let i = this.count(); i > 0; i -= 1) {
            const other = constantOf(this.at(i - 1).step);
            if (other !== null && other.same(id)) {
                return i;
            }
        }
        return null;
    }

    cycle(bindings: Bindings, id: DeclarationId, first: uint32, calls: List<Span>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const site = syntax.span(bindings.nameNode(id));
        if (!reports.admitWork(chargeDependency, this.count() - first + rowCount(calls), site)) {
            return false;
        }
        let sites = createList<Span>();
        for (let i = first; i < this.count(); i += 1) {
            const use = siteOf(this.at(i).step);
            if (use !== null) {
                appendRow(sites, syntax.span(use));
            }
        }
        for (let i: uint32 = 0; i < rowCount(calls); i += 1) {
            appendRow(sites, rowAt(calls, i));
        }
        const result = rowCount(calls) === 0 ? this.result(first) : null;
        if (result !== null) {
            circularResult(
                bindings,
                is<Routine>(syntax.production(bindings.definition(id))) ? id : result,
                sites,
                reports,
            );
            return false;
        }
        const code = rowCount(calls) === 0 && this.inferred(bindings, first) ? issueCONST01 : issueCONST02;
        if (rowCount(sites) === 0) {
            reports.report(Finding.plain(code, site, null));
            return false;
        }
        let rest = createList<Span>();
        for (let i: uint32 = 1; i < rowCount(sites); i += 1) {
            appendRow(rest, rowAt(sites, i));
        }
        reports.report(Finding.traced(code, site, rowAt(sites, 0), move(rest)));
        return false;
    }

    // A cycle of types alone, or one that needs a value.
    inferred(bindings: Bindings, first: uint32): boolean {
        for (let i = first; i < this.count(); i += 1) {
            const step = this.at(i).step;
            if (!is<NeedType>(step)) {
                return false;
            }
            const data = bindings.syntax().production(bindings.definition(step.id));
            if (is<ModuleConstant>(data) && data.annotation !== null) {
                return false;
            }
        }
        return true;
    }

    // The first function in a cycle of types and results. Null if a value or something else is in it.
    result(first: uint32): DeclarationId | null {
        let found: DeclarationId | null = null;
        for (let i = first; i < this.count(); i += 1) {
            const step = this.at(i).step;
            if (is<NeedResult>(step)) {
                found = found ?? step.id;
            } else if (!is<NeedType>(step)) {
                return null;
            }
        }
        return found;
    }

    // The innermost step from this position on that the check can do without. Among proposed results it is the outermost.
    spare(first: uint32): uint32 | null {
        let found: uint32 | null = null;
        for (let i = this.count(); i > first; i -= 1) {
            const step = this.at(i - 1).step;
            if (!optional(step)) {
                continue;
            }
            if (is<NeedResult>(step)) {
                found = i - 1;
            } else if (found === null) {
                return i - 1;
            }
        }
        return found;
    }

    // The innermost proposed result from this position on.
    proposal(): uint32 | null {
        for (let i = this.count(); i > 0; i -= 1) {
            const step = this.at(i - 1).step;
            if (is<NeedResult>(step) && step.proposed) {
                return i - 1;
            }
        }
        return null;
    }

    // What waited for the failed step has no value either. It is not asked again.
    refuse(first: uint32, tasks: mut<HeaderTasks>, inputs: mut<Initializers>): void {
        for (let i = this.count(); i > first; i -= 1) {
            const step = this.at(i - 1).step;
            if (is<Helper>(step)) {
                tasks.refuseBody(step.id);
            }
            if (is<NeedResult>(step) && tasks.waitsForResult(step.id)) {
                tasks.refuseBody(step.id);
            }
            const id = constantOf(step);
            if (id !== null) {
                inputs.fail(id);
            }
        }
    }
}
