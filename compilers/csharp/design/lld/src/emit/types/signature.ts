import { design } from "../../design.js";
import { type Use } from "@program/targets/control/events";
import { type Call } from "@core/bodies/expressions";
import { type ImplicitlyCopyable } from "@platform/core";
import { Applied } from "../../tree/applied.js";
import { Id } from "@base/identity/id";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
import { type InstanceKey, type ExternalKey } from "@core/storage/key";
import { type SelectedBody, type Invocation } from "@program/targets/control/bodies";
import { type Scopes } from "../../layout/scopes.js";
import type { Shapes } from "../../layout/size.js";
import type { Invoke } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import type { TypeId } from "@types/rows/type-rows";
import type { NeedId, Site } from "@program/targets/needs/need";
import type { Source } from "../frame/source.js";

export function openParameters(shapes: Shapes, body: SelectedBody, scopes: mut<Scopes>, row: mut<Routine>): void {
    design();
}

export function callArguments(
    source: Source,
    scopes: Scopes,
    id: ExpressionRef,
    target: Id<InstanceKey>,
    code: mut<Invoke>,
): void {
    design();
}

export class Passed implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly formal: BindingRef | null;
    readonly index: uint32 | null;

    constructor(type: TypeId, formal: BindingRef | null, index: uint32 | null) {
        design();
    }
}

export function calledOn(call: Call<Use, Invocation>, id: ExpressionRef): ExpressionRef {
    design();
}

export function operationSlot(
    source: Source,
    scopes: mut<Scopes>,
    place: ExpressionRef,
    target: Id<ExternalKey>,
    passed: Passed,
): Type {
    design();
}

/** [lld] A call as its need says at this site: a declared function, a member of a native bound, a member of a policy or the list of a function type. */
export class CalledForm implements ImplicitlyCopyable {
    readonly method: string;
    /** [lld] The type whose default value stands in front of the point. Null for a declared function in the same class. */
    readonly owner: Type | null;
    readonly lendsReceiver: boolean;
    readonly keepsReceiver: boolean;

    constructor(method: string, owner: Type | null, lendsReceiver: boolean, keepsReceiver: boolean) {
        design();
    }
}

/** [lld] The only place that reads the form of a call. Native: the function, or `default(R).Keeps`. ByParameter: the member of the parameter that Heads names. Fixed: the function of that target. Select: the body that the requirement names. */
export function calledForm(source: Source, scopes: Scopes, need: NeedId, call: Site): CalledForm {
    design();
}

export function formalSlot(
    source: Source,
    scopes: mut<Scopes>,
    id: ExpressionRef,
    target: Id<InstanceKey>,
    passed: Passed,
): Type {
    design();
}

export function formalType(shapes: Shapes, target: Id<InstanceKey>, input: BindingRef, closed: TypeId): TypeId {
    design();
}

export function application(shapes: Shapes, scopes: Scopes, target: Id<InstanceKey>, key: InstanceKey | null): Applied {
    design();
}

export function elementSlot(source: Source, scopes: Scopes, receiver: Use, type: TypeId): Type | null {
    design();
}

export function storedSlot(source: Source, scopes: Scopes, id: ExpressionRef, use: Use, type: TypeId): Type {
    design();
}
