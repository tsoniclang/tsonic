/** [lld]
 * Responsibility: The steps of the driver, the path of the active steps with their sites, and the locations of a cycle
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Question } from "../applications/translation.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { NeedHeader, type Prerequisite } from "../../signatures/inputs/inputs.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Initializers } from "./initializers.js";

export class Helper implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;

    constructor(site: NodeId | null, id: DeclarationId) {
        design();
    }
}

export class Reach implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;

    constructor(site: NodeId | null, id: DeclarationId) {
        design();
    }
}

export class NeedType implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;

    constructor(site: NodeId | null, id: DeclarationId) {
        design();
    }
}

export class Useful implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly id: DeclarationId;

    constructor(site: NodeId, id: DeclarationId) {
        design();
    }
}

export class NeedResult implements ImplicitlyCopyable {
    readonly site: NodeId | null;
    readonly id: DeclarationId;
    readonly proposed: boolean;

    constructor(site: NodeId | null, id: DeclarationId, proposed: boolean) {
        design();
    }
}

export class Named implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly type: TypeId;

    constructor(site: NodeId, type: TypeId) {
        design();
    }
}

export class NeedMember implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly head: NodeId;
    readonly required: DeclarationId;

    constructor(site: NodeId, head: NodeId, required: DeclarationId) {
        design();
    }
}

export type Step = Prerequisite | Helper | Reach | Named | NeedType | NeedResult | NeedMember | Useful | Question;

export function signatureNeeded(tasks: HeaderTasks, site: NodeId, id: DeclarationId): NeedHeader | NeedResult {
    design();
}

export function siteOf(step: Step): NodeId | null {
    design();
}

export function origin(bindings: Bindings, step: Step): Span {
    design();
}

export function optional(step: Step): boolean {
    design();
}

export class Found implements ImplicitlyCopyable {
    readonly constants: uint32;
    readonly helpers: uint32;

    constructor(constants: uint32, helpers: uint32) {
        design();
    }
}

export class Marks implements ImplicitlyCopyable {
    readonly active: uint32;
    readonly followed: uint32;
    readonly found: Found;
    readonly walks: uint32;
    readonly sources: uint32;

    constructor(active: uint32, followed: uint32, found: Found, walks: uint32, sources: uint32) {
        design();
    }
}

export class Entry implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly step: Step;
    readonly marks: Marks;

    constructor(depth: uint32, step: Step, marks: Marks) {
        design();
    }
}

export class Path {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): borrow<Entry, this> {
        design();
    }

    top(): Entry {
        design();
    }

    enter(this: mut<Path>, entry: Entry): boolean {
        design();
    }

    leave(this: mut<Path>): void {
        design();
    }

    after(id: DeclarationId): uint32 | null {
        design();
    }

    cycle(bindings: Bindings, id: DeclarationId, first: uint32, calls: List<Span>, reports: mut<Reports>): boolean {
        design();
    }

    inferred(bindings: Bindings, first: uint32): boolean {
        design();
    }

    result(first: uint32): DeclarationId | null {
        design();
    }

    spare(first: uint32): uint32 | null {
        design();
    }

    proposal(): uint32 | null {
        design();
    }

    refuse(first: uint32, tasks: mut<HeaderTasks>, inputs: mut<Initializers>): void {
        design();
    }
}
