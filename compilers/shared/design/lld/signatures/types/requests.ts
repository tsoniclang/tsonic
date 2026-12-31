import type { TypeList } from "../../types/rows/type-rows.js";
/** [lld]
 * Move the ordered suffix of applications discovered while preparing a delayed
 * annotation out of the ready header list. Keep a range for that annotation,
 * including nested constructor uses. Resume in source order on every active trial.
 * Rewinding the trial retains the prepared range and drops its fitted terms.
 * An entry list belongs to a constructor domain. Reject it at the
 * brackets if it reaches an ordinary type argument, before preparing
 * its elements as standalone types, including for a shadowed typefn.
 * Data and work: A written range, its context, its delayed static arguments and their active trial
 * Excludes: classifying a named application
 */

import type { List } from "../../platform/list.js";
import { design } from "../../design.js";
import { type NodeList, type NodeId } from "../../syntax/nodes/node.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type Syntax } from "../../syntax/tree/tree.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { type Application, type ConstructorUse, Kinds } from "../inputs/kinds.js";
import type { AnnotationUse } from "../../platform/vocabulary.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { Annotations } from "../inputs/type-syntax.js";

export class AnnotationRole implements ImplicitlyCopyable {
    readonly label: AnnotationUse;

    constructor(label: AnnotationUse) {
        this.label = label;
    }
    same(other: AnnotationRole): boolean {
        design();
    }
    local(): boolean {
        design();
    }
    pattern(): boolean {
        design();
    }
}

export const localRole = new AnnotationRole("Local");
export const argumentRole = new AnnotationRole("Argument");

export class WrittenRange implements ImplicitlyCopyable {
    readonly root: NodeId;
    readonly end: uint32;
    readonly self: TypeId | null;
    readonly direct: NodeId | null;
    readonly role: AnnotationRole | null;

    static argument(
        syntax: Syntax,
        node: NodeId,
        self: TypeId | null,
        pattern: boolean,
        constructing: boolean,
    ): WrittenRange {
        design();
    }

    constructor(start: uint32, end: uint32, self: TypeId | null, direct: NodeId | null, role: AnnotationRole | null) {
        design();
    }

    pattern(syntax: Syntax): NodeId | null {
        design();
    }
}

export class BodyAnnotation implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly written: WrittenRange;
    readonly first: uint32;
    readonly count: uint32;
    readonly applicationsEnd: uint32;

    constructor(position: uint32, written: WrittenRange, first: uint32, count: uint32, end: uint32) {
        design();
    }
}

export class Requests {
    inputs: NodeList;

    constructor() {
        design();
    }

    delay(
        this: mut<Requests>,
        written: WrittenRange,
        first: uint32,
        count: uint32,
        applications: mut<List<Application | ConstructorUse>>,
        start: uint32,
    ): void {
        design();
    }

    applications(range: BodyAnnotation): List<Application | ConstructorUse> {
        design();
    }

    deferred(root: NodeId): BodyAnnotation | null {
        design();
    }

    input(range: BodyAnnotation, slot: uint32): NodeId {
        design();
    }

    mark(): uint32 {
        design();
    }

    rewind(this: mut<Requests>, mark: uint32, annotations: mut<Annotations>, types: mut<Types>): void {
        design();
    }

    open(this: mut<Requests>, range: BodyAnnotation): void {
        design();
    }
}

export class Preparation {
    constructor(bindings: Bindings, annotations: mut<Annotations>, kinds: mut<Kinds>) {
        design();
    }

    prepare(
        this: mut<Preparation>,
        written: WrittenRange,
        types: Types,
        inputs: mut<NodeList>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}

export class SignatureWork {
    requests: Requests;
    items: TypeList;
    kinds: Kinds;

    constructor() {
        design();
    }
}
