/** [lld]
 * The open types of a declaration beside the closed ones of an application. Use the nominal declaration
 * and the checked method template, with the original field and method parameter identities, once.
 * Program.classLayout(type).fields gives the ordered Field rows. A nominal Field.declared is its open
 * type and Field.type its closed type. The method's application.owner names the owner. formals(owner)
 * and formals(id) are separate ordered lists. Use argument for either binder, never a closed-type search.
 * A parameter without a written name, such as the hole of a type constructor, is no formal.
 * What a definition requires, and which applications share a body, is in needs/.
 */
import { design } from "../../design.js";
import type { SelectedBody } from "./control/bodies.js";
import type { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { List } from "../../platform/list.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BindingRef, ExpressionRef } from "../../core/bodies/structure.js";
import type { InstanceId, InstanceKey, RequirementKey } from "../../core/storage/key.js";
import type { borrow, origins, ImplicitlyCopyable } from "../../platform/core.js";
import type { DeclaredField, Program, StaticContract } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

import type { SharedShape } from "./families.js";
/** [lld] A declaration or body application. The same argument can fill two distinct binders. */
export type Subject = InstanceId | TypeId;

export class EndRequirement implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly fails: boolean;
    constructor(needed: boolean, fails: boolean) {
        design();
    }
}

/** [lld]
 * One written binder. Retain direct checked claims in evidence order,
 * applied to variables in the declaring scope. An unsupported condition
 * is not evidence for a bound. Mark the list incomplete in that case.
 * Never derive a bound from calls, a particular witness or a name.
 */
export class Formal {
    readonly type: TypeId;
    readonly name: string | null;
    readonly contracts: IdList<TypeRow>;
    readonly complete: boolean;

    constructor(program: Program, type: TypeId) {
        design();
    }
}

import type { End } from "./control/cleanup.js";

/** [lld] Requirements of a selected application. Match each site to its original position by binding, expression, call or requirement. A comparison names the operation, whose two uses identify its operands. Keep repeated sites. A hash call has the ordinary selected call witness. */
export class OperationSites {
    readonly ends: List<End>;
    readonly copies: List<ExpressionRef>;
    readonly comparisons: List<ExpressionRef>;
    readonly calls: List<ExpressionRef>;

    constructor(body: SelectedBody) {
        design();
    }
}

export class Definitions {
    constructor(program: Program, selected: Selection) {
        design();
    }
    /** [lld]
     * Return only the subject's own parameters in declaration order.
     * Resolve a selected method by its recorded source identity. A nominal
     * type, an interface self or an open member identifies its own owner. Never
     * conflate class, method and interface parameters with equal spellings.
     */
    /** [lld] Read the open fields in source order. Reject a non-class declaration. */
    fields(declaration: DeclarationId): borrow<List<DeclaredField>, this> {
        design();
    }

    /** [lld] The class formal named by this method parameter, if any. */
    receiverParameter(method: DeclarationId, parameter: TypeId): TypeId | null {
        design();
    }

    formals(subject: InstanceId | TypeId | DeclarationId): List<Formal> {
        design();
    }

    /** [lld] Resolve an owner or method binder by declaration and position. Null for an unrelated binder. */
    argument(subject: Subject, parameter: TypeId): TypeId | null {
        design();
    }
    /** [lld] For a parameter of this application return its closed language end and failure.
     * Reject an unrelated binder. Native storage destruction remains with the target. */
    end(subject: Subject, parameter: TypeId): EndRequirement {
        design();
    }

    /** [lld] Return the open declaration for an interface application or its self type. No runtime delivery is necessary. Other types have no contract here. */
    contract(type: TypeId): borrow<StaticContract | null, this> {
        design();
    }

    /** [lld] Read the reachable expression sites and unfiltered end operations of one selected host application. Derive no new access, dispatch or cleanup decision. */
    operations(id: InstanceId): OperationSites {
        design();
    }

    /** [lld] Read the original result and the types at corresponding selected occurrences. Check the local stamp. Generated homes inherit their slot types. Additional implicit homes have no binder. */
    /** [lld] The declared type of the receiver, if present. Keep the original variables even when two arguments have the same closed type. */
    receiver(id: InstanceId): TypeId | null {
        design();
    }

    /** [lld] The open result of the signature, the counterpart of the closed signature of the selected body. */
    result(id: InstanceId): TypeId | null {
        design();
    }
    binding(id: InstanceId, ref: BindingRef): TypeId | null {
        design();
    }
    expression(id: InstanceId, ref: ExpressionRef): TypeId | null {
        design();
    }
    /** [lld] A direct local or native invocation retains the owner and actuals of its declaration before substitution. */
    call(id: InstanceId, ref: ExpressionRef): InstanceKey | null {
        design();
    }

    /** [lld] Read a retained static interface requirement, disjoint from direct applications. Validate the expression stamp for either lookup. */
    requirement(id: InstanceId, ref: ExpressionRef): RequirementKey | null {
        design();
    }

    /** [lld] Supply the open source, declaration pattern, binders and application together. Only structural types allow layout keys. Null without a witnessed open form, and for a type that is no union. */
    union(type: TypeId): origins<SharedShape | null, this> {
        design();
    }

    /** [lld] The open record that this record comes from, such as Row<K, V>. Null without a witnessed open form, and for a type that is no record. */
    record(type: TypeId): origins<SharedShape | null, this> {
        design();
    }

    /** [lld] The common payload name for a union, including a closed union with no open source. */
    unionName(type: TypeId): string {
        design();
    }

    /** [lld] Image of a written alternative under this instance's checked substitution,
     * shared by its arrows. Return null for an unknown union or a non-member.
     * This direction is defined even when alternatives collapse or exchange places. */
    armImage(application: InstanceId, union: TypeId, member: TypeId): TypeId | null {
        design();
    }

    /** [lld] Project a member of from into to. Use the complete pattern and its image in either direction. Return null for a non-member or an unproved correspondence. */
    arm(to: TypeId, from: TypeId, member: TypeId): TypeId | null {
        design();
    }
}
