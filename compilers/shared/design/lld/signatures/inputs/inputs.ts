/** [lld]
 * Schedule a function application in a signature as a value question in
 * the enclosing declaration. Do not assume the first member of a family wins.
 * Data and work: Typed task identities, states, ordered prerequisites and validated answers
 * Excludes: evaluating a constant
 * Schedule NeedCalculation with the original use and environment. Wait for the selected callable
 * header before demanding evaluation. Keep the term separate from the answer of this header step. The
 * same prerequisite may unblock multiple dependents.
 */

import type { Request } from "../../types/rows/environments.js";
import { design } from "../../design.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { Id } from "../../base/identity/id.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type List } from "../../platform/list.js";

import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Dimension } from "../../platform/vocabulary.js";
import type { TypeId } from "../../types/rows/type-rows.js";

/** [lld] Recognize a scalar alias by its resolved check marker. The marker
 * is a signature dependency after the base and the fixed input dependencies. */
export function refinement(bindings: Bindings, owner: DeclarationId): NodeId | null {
    design();
}

export type HeaderId = Id<HeaderTask>;

export class HeaderPart implements ImplicitlyCopyable {
    readonly index: uint32;

    constructor(index: uint32) {
        this.index = index;
    }
    same(other: HeaderPart): boolean {
        design();
    }
}

export const domainPart = new HeaderPart(0);
export const defaultPart = new HeaderPart(1);
export const conditionPart = new HeaderPart(3);

export class Subject implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly part: HeaderPart;

    constructor(declaration: DeclarationId, part: HeaderPart) {
        design();
    }
}

export class NeedConstant implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly constant: DeclarationId;

    constructor(site: NodeId, constant: DeclarationId) {
        design();
    }
}

export class NeedExpression implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly owner: DeclarationId;

    constructor(site: NodeId, owner: DeclarationId) {
        design();
    }
}

export class NeedHeader implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly header: HeaderId;

    constructor(site: NodeId, header: HeaderId) {
        design();
    }
}

export class NeedCalculation implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly request: Request;

    constructor(site: NodeId, request: Request) {
        design();
    }
}

export type Prerequisite = NeedExpression | NeedConstant | NeedHeader | NeedCalculation;

export class Pending implements ImplicitlyCopyable {
    readonly task: HeaderId;
    readonly position: uint32;
    readonly input: Prerequisite;

    constructor(task: HeaderId, position: uint32, input: Prerequisite) {
        design();
    }

    site(): NodeId {
        design();
    }
}

export class Finished implements ImplicitlyCopyable {
    readonly header: Subject;

    constructor(header: Subject) {
        design();
    }
}

export class Refused implements ImplicitlyCopyable {
    readonly dimension: Dimension;

    constructor(dimension: Dimension) {
        design();
    }
}

export class Failed implements ImplicitlyCopyable {
    readonly reason: DiagnosticCode | Refused;
    readonly site: NodeId;

    constructor(reason: DiagnosticCode | Refused, site: NodeId) {
        design();
    }
}

export type HeaderState = Pending | Finished | Failed;

export class ConstantAnswer implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly term: TypeId;

    constructor(declaration: DeclarationId, term: TypeId) {
        design();
    }
}

export type Answer = ConstantAnswer | HeaderId | Failed;

export class PrerequisiteAnswer implements ImplicitlyCopyable {
    readonly request: Pending;
    readonly answer: Answer;

    constructor(request: Pending, answer: Answer) {
        design();
    }
}

export class HeaderTask {
    readonly subject: Subject;
    inputs: List<Prerequisite>;
    // A null state is internal to collection, waiting only for class loan layouts.
    state: HeaderState | null;

    constructor(subject: Subject) {
        design();
    }
}

export class HeaderInputs {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    argumentCount(): uint32 {
        design();
    }
    argument(position: uint32): NeedConstant {
        design();
    }

    input(site: NodeId): NeedConstant | null {
        design();
    }

    consumer(site: NodeId): uint32 | null {
        design();
    }

    // [lld] Reserve a task for an early callable type before a client can
    // [lld] read it. More inputs make it an ordinary pending task. Consume
    // [lld] all layout-only tasks before exposing states to evaluation,
    // [lld] including dependencies on earlier completed tasks. A new
    // [lld] consumer of a finished header reads it directly. Keep each
    // [lld] unfinished dependency in order, including value questions.
    afterLayouts(position: uint32): HeaderId | null {
        design();
    }

    formed(this: mut<HeaderInputs>, id: HeaderId): void {
        design();
    }

    state(id: HeaderId): HeaderState {
        design();
    }
    subject(id: HeaderId): Subject {
        design();
    }

    forDeclaration(id: DeclarationId): HeaderId | null {
        design();
    }

    pending(id: DeclarationId): boolean {
        design();
    }

    require(request: Pending): Prerequisite {
        design();
    }

    fail(this: mut<HeaderInputs>, request: Pending, cause: Failed): Failed {
        design();
    }

    // [lld] A closed application encountered while forming a header becomes the next prerequisite.
    // [lld] Retain accepted inputs and earlier annotations. Resume only after checking the answer.
    wait(this: mut<HeaderInputs>, prior: Pending, calculation: Request): Pending {
        design();
    }

    advance(this: mut<HeaderInputs>, request: Pending): Pending | null {
        design();
    }

    finish(this: mut<HeaderInputs>, request: Pending): Finished {
        design();
    }

    assertComplete(): void {
        design();
    }

    domains(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        design();
    }

    waitsForDomain(id: DeclarationId): boolean {
        design();
    }

    // [lld] Collect prerequisites of ordinary bounds and result promises apart from
    // [lld] static domains and defaults. Do not request the same expression from the body header.
    // [lld] A declaration without a nonstatic bound has no conditions task.
    conditions(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        design();
    }

    waitsForConditions(id: DeclarationId): boolean {
        design();
    }

    // [lld] Only a written default can require a defaults task. Its first dependency is
    // [lld] the delayed conditions or binder domain, before the dependencies of the defaults.
    defaults(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        design();
    }

    defaultsOf(id: DeclarationId): HeaderId | null {
        design();
    }

    waitsForDefaults(id: DeclarationId): boolean {
        design();
    }

    declaration(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        design();
    }
}
