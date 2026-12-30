/** [lld]
 * Data and work: Declaration records and member evidence
 * Excludes: queue operations and pending state
 */

import { design } from "../../design.js";
import type { Field } from "../../syntax/nodes/declaration.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { ExternalRules, OperationRule, RulesId } from "../../source/external.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ResultMode } from "../../types/rows/origins.js";
import type { ClassRule } from "../inputs/categories.js";
import type { ReturnSource } from "./results.js";
import { type ParameterList, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";

import type { SignatureFormation } from "./annotations.js";
import type { Substitutions } from "../../types/relations/substitution.js";

// [lld] Keep only published declarations and the corresponding receiver projections.
export class InspectedHeaders {
    // [lld] Retain the checked projections only for an inspection.
    substitutions: Substitutions | null;
    rows: Declarations | null;
    constructor() {
        design();
    }

    /** [lld]
     * Keep the declarations together with the projections checked for them.
     * Take the cache from the finished formation without retaining its pending work.
     */
    retain(this: mut<InspectedHeaders>, rows: owned<Declarations>, formation: mut<SignatureFormation>): void {
        design();
    }
}

export class CallableHeader implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly receiver: PassingMode | null;
    readonly bodyResult: TypeId;
    readonly external: RulesId | null;
    readonly suspension: FunctionModifier | null;

    constructor(
        signature: TypeId,
        receiver: PassingMode | null,
        bodyResult: TypeId,
        external: RulesId | null,
        suspension: FunctionModifier | null,
    ) {
        design();
    }
}

export class OpenFunction {
    readonly id: DeclarationId;
    readonly receiver: PassingMode | null;
    readonly inputs: ParameterList;

    constructor(id: DeclarationId, receiver: PassingMode | null, inputs: owned<ParameterList>) {
        design();
    }
}

export class ClassHeader implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly fields: uint32;
    readonly reference: boolean;
    readonly rule: ClassRule | null;

    constructor(type: TypeId, fields: uint32, reference: boolean, rule: ClassRule | null) {
        design();
    }

    compares(): boolean {
        design();
    }
}

export class InterfaceHeader implements ImplicitlyCopyable {
    readonly self: TypeId;

    constructor(self: TypeId) {
        design();
    }
}

export class FieldHeader implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly type: TypeId;
    readonly access: ResultMode;
    readonly frozen: boolean;
    readonly restricted: boolean;

    readonly noSource: boolean;

    constructor(owner: DeclarationId, type: TypeId, access: ResultMode, field: Field, noSource: boolean) {
        design();
    }
}

export class Place implements ImplicitlyCopyable {
    readonly number: uint32 | null;
    readonly type: TypeId;
    readonly access: ResultMode;
    readonly given: boolean;

    constructor(number: uint32 | null, type: TypeId, access: ResultMode, given: boolean) {
        design();
    }
}

export class AliasHeader implements ImplicitlyCopyable {
    readonly target: TypeId;

    constructor(target: TypeId) {
        design();
    }
}

export class ConstantHeader implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export type Header = CallableHeader | ClassHeader | InterfaceHeader | FieldHeader | AliasHeader | ConstantHeader;

export class Declarations {
    hooks: PairIndex;

    constructor(count: uint32) {
        design();
    }

    extend(this: mut<Declarations>, count: uint32): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(id: DeclarationId): borrow<Header | null, this> {
        design();
    }

    contract(this: mut<Declarations>, rules: owned<ExternalRules>): RulesId {
        design();
    }

    rules(id: owned<RulesId>): borrow<ExternalRules> {
        design();
    }

    completeRules(this: mut<Declarations>, id: RulesId, effects: OperationRule): void {
        design();
    }

    split(this: mut<Declarations>, id: RulesId, places: owned<List<Place>>): void {
        design();
    }

    placeCount(id: RulesId): uint32 {
        design();
    }

    place(id: RulesId, index: uint32): Place {
        design();
    }

    application(rules: RulesId, owner: uint32, actuals: uint32): RulesId | null {
        design();
    }

    apply(
        this: mut<Declarations>,
        rules: RulesId,
        owner: uint32,
        actuals: uint32,
        closed: owned<ExternalRules>,
    ): RulesId {
        design();
    }

    publish(this: mut<Declarations>, id: DeclarationId, header: Header): void {
        design();
    }

    open(this: mut<Declarations>, header: owned<OpenFunction>): void {
        design();
    }

    give(this: mut<Declarations>, id: DeclarationId, returns: owned<List<ReturnSource>>): void {
        design();
    }

    returnCount(id: DeclarationId): uint32 {
        design();
    }

    returnAt(id: DeclarationId, position: uint32): ReturnSource {
        design();
    }

    unfinished(id: DeclarationId): boolean {
        design();
    }

    waits(id: DeclarationId): boolean {
        design();
    }

    opening(id: DeclarationId): borrow<OpenFunction, this> {
        design();
    }

    refuseBody(this: mut<Declarations>, id: DeclarationId): void {
        design();
    }
    refusedBody(id: DeclarationId): boolean {
        design();
    }

    number(this: mut<Declarations>, id: DeclarationId, position: uint32): void {
        design();
    }

    module(id: DeclarationId): uint32 | null {
        design();
    }

    numbered(position: uint32): DeclarationId | null {
        design();
    }

    term(id: DeclarationId): TypeId | null {
        design();
    }

    answer(this: mut<Declarations>, id: DeclarationId, term: TypeId): void {
        design();
    }

    learn(this: mut<Declarations>, node: NodeId, term: TypeId): void {
        design();
    }

    learned(node: NodeId): TypeId | null {
        design();
    }

    refuseAnswer(this: mut<Declarations>, node: NodeId): void {
        design();
    }
    unanswered(node: NodeId): boolean {
        design();
    }

    dropHook(id: DeclarationId): DeclarationId | null {
        design();
    }

    requiresFinish(id: DeclarationId): boolean {
        design();
    }
}

// [lld] Publish the concrete method selected for each nominal claim and required declaration.
// [lld] An open bound supplies a predicate. Typing projects the member from the proved
// [lld] contract and the receiver at the use, including observations at that site.
export class MemberEvidence {
    constructor() {
        design();
    }

    implementation(head: NodeId, required: DeclarationId): DeclarationId | null {
        design();
    }

    count(): uint32 {
        design();
    }
    required(pair: uint32): DeclarationId {
        design();
    }
    supplier(pair: uint32): DeclarationId {
        design();
    }

    implement(this: mut<MemberEvidence>, head: NodeId, required: DeclarationId, candidate: DeclarationId): void {
        design();
    }
}
