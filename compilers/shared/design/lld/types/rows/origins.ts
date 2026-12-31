/** [lld]
 * Data and work: Result modes, source terms and interned result bindings
 * Excludes: guessing a caller's place
 */

import { design } from "../../design.js";
import type { OriginShape, ResultAccess } from "../../platform/vocabulary.js";
import { Id } from "../../base/identity/id.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { RecordSites, type StepId, type StepList } from "../domains/steps.js";

class OriginExtent implements ImplicitlyCopyable {
    readonly label: OriginShape;

    constructor(label: OriginShape) {
        this.label = label;
    }
    same(other: OriginExtent): boolean {
        design();
    }
    leaf(): boolean {
        design();
    }
    common(): boolean {
        design();
    }
    subtree(): boolean {
        design();
    }
}

export const leafOrigin = new OriginExtent("Leaf");
export const commonOrigin = new OriginExtent("Common");
export const subtreeOrigin = new OriginExtent("Subtree");

class ResultMode implements ImplicitlyCopyable {
    readonly label: ResultAccess;

    constructor(label: ResultAccess) {
        this.label = label;
    }
    same(other: ResultMode): boolean {
        design();
    }
    value(): boolean {
        design();
    }
    read(): boolean {
        design();
    }
    mutable(): boolean {
        design();
    }
}

export const valueMode = new ResultMode("Value");
export const readMode = new ResultMode("Read");
export const mutableMode = new ResultMode("Mut");
export type { OriginExtent, ResultMode };

export class Provider implements ImplicitlyCopyable {
    readonly parameter: uint32 | null;
    readonly carried: boolean;
    readonly inputDepth: uint32 | null;
    readonly stored: StepId | null;

    constructor(parameter: uint32 | null, carried: boolean, inputDepth: uint32 | null, stored: StepId | null) {
        design();
    }
}

class Origin implements ImplicitlyCopyable {
    readonly offset: uint32;
    readonly parameter: uint32 | null;

    readonly access: ResultMode;
    readonly carried: boolean;
    readonly shape: OriginExtent;
    readonly inputDepth: uint32 | null;
    readonly stored: StepId | null;

    constructor(offset: uint32, width: uint32, source: Provider, access: ResultMode, shape: OriginExtent) {
        design();
    }

    fieldCount(): uint32 {
        design();
    }

    agrees(other: Origin): boolean {
        design();
    }
}

export type ResultBindingId = Id<ResultBinding>;

export class ResultBinding {
    readonly access: ResultMode;

    constructor(access: ResultMode) {
        design();
    }

    /** [lld] Map receiver and parameter origins to the actual input order of the call. */
    namesInput(receiver: boolean, position: uint32): boolean {
        design();
    }

    needsProjection(): boolean {
        design();
    }

    append(
        this: mut<ResultBinding>,
        first: uint32,
        path: StepList,
        source: Provider,
        access: ResultMode,
        shape: OriginExtent,
    ): void {
        design();
    }

    field(position: uint32, depth: uint32): StepId {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: owned<uint32>): borrow<Origin> {
        design();
    }
}

export class ResultBindings {
    readonly owned: ResultBindingId;

    constructor() {
        design();
    }

    has(id: ResultBindingId): boolean {
        design();
    }

    at(id: owned<ResultBindingId>): borrow<ResultBinding> {
        design();
    }

    intern(this: mut<ResultBindings>, binding: owned<ResultBinding>): ResultBindingId {
        design();
    }
}

export class LoanPath {
    readonly fields: StepList;
    access: ResultMode;
    shape: OriginExtent;
    readonly slot: uint32 | null;
    readonly opaque: boolean;

    constructor(
        fields: owned<StepList>,
        access: ResultMode,
        shape: OriginExtent,
        slot: uint32 | null,
        opaque: boolean,
    ) {
        design();
    }

    merge(this: mut<LoanPath>, fields: StepList, access: ResultMode, shape: OriginExtent): boolean {
        design();
    }
}

export function strongest(left: ResultMode, right: ResultMode): ResultMode {
    design();
}

export class LoanContents {
    constructor() {
        design();
    }

    addLoan(this: mut<LoanContents>, owner: DeclarationId, access: ResultMode): boolean {
        design();
    }

    addApplied(this: mut<LoanContents>, owner: DeclarationId): boolean {
        design();
    }
    addParameter(this: mut<LoanContents>, owner: DeclarationId, slot: uint32, hidden: boolean): boolean {
        design();
    }

    /** [lld] This class directly retains the parameter behind its native boundary. */
    hidden(owner: DeclarationId, slot: uint32): boolean {
        design();
    }

    none(owner: DeclarationId): boolean {
        design();
    }

    loan(owner: DeclarationId): ResultMode | null {
        design();
    }

    applied(owner: DeclarationId): boolean {
        design();
    }
    parameter(owner: DeclarationId, slot: uint32): boolean {
        design();
    }
}

export class OriginLayouts {
    components: PairIndex;
    sites: RecordSites;
    contents: LoanContents;

    constructor() {
        design();
    }

    declareDefault(this: mut<OriginLayouts>, binder: NodeId, node: NodeId): void {
        design();
    }
    defaultNode(binder: NodeId): NodeId | null {
        design();
    }

    close(this: mut<OriginLayouts>, node: NodeId, paths: owned<List<LoanPath>>): void {
        design();
    }

    reopen(this: mut<OriginLayouts>, start: uint32, end: uint32): void {
        design();
    }

    closing(node: NodeId): uint32 | null {
        design();
    }
    closedCount(index: uint32): uint32 {
        design();
    }
    closedPath(index: owned<uint32>, position: owned<uint32>): borrow<LoanPath> {
        design();
    }

    empty(owner: DeclarationId): boolean {
        design();
    }

    declareLoanless(this: mut<OriginLayouts>, owner: DeclarationId, slot: uint32): void {
        design();
    }
    loanless(owner: DeclarationId, slot: uint32): boolean {
        design();
    }

    field(this: mut<OriginLayouts>, field: DeclarationId, owner: DeclarationId): void {
        design();
    }

    belongs(field: DeclarationId, owner: DeclarationId): boolean {
        design();
    }

    record(this: mut<OriginLayouts>, owner: DeclarationId, paths: owned<List<LoanPath>>): void {
        design();
    }

    prefix(prefix: uint32, field: StepId): uint32 | null {
        design();
    }

    target(owner: DeclarationId, prefix: uint32): uint32 | null {
        design();
    }

    pathCount(owner: DeclarationId): uint32 | null {
        design();
    }

    path(owner: owned<DeclarationId>, position: owned<uint32>): borrow<LoanPath> {
        design();
    }
}
