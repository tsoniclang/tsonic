import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import { type TypeId } from "@types/rows/type-rows";
import { Scopes, Written } from "../../layout/scopes.js";
import type { Shapes } from "../../layout/size.js";
import type { Type } from "../../tree/type.js";

export function openBody(shapes: Shapes, body: SelectedBody): Id<InstanceKey> | null {
    design();
}

export function expressionType(shapes: Shapes, scopes: Scopes, body: SelectedBody, ref: ExpressionRef): Type {
    design();
}

export function bindingType(shapes: Shapes, scopes: Scopes, body: SelectedBody, row: Binding): Type {
    design();
}

/** [lld] One question for cleanup, protection and moves: is there anything to do when this value ends? The closed type answers, and a declared type with a parameter always says yes in a body for several applications. */
export function hasEnd(shapes: Shapes, body: SelectedBody, type: TypeId, declared: TypeId | null): boolean {
    design();
}

export function expressionEnds(shapes: Shapes, body: SelectedBody, ref: ExpressionRef): boolean {
    design();
}

/** [lld] The same value where a container or a task holds it. A wait gives this form, and adapt turns Maybe<string> into string?. */
export function expressionItem(shapes: Shapes, scopes: Scopes, body: SelectedBody, ref: ExpressionRef): Type {
    design();
}

export function resultOf(shapes: Shapes, scopes: Scopes, body: SelectedBody): Type {
    design();
}

/** [lld] Caller and body ask the same: the declared result is a parameter, so the loan covers the whole value for every argument. */
export function lendsParameter(shapes: Shapes, body: SelectedBody): boolean {
    design();
}

export function writtenOf(type: Type, closed: TypeId): Written {
    design();
}

export function armSlot(shapes: Shapes, scopes: mut<Scopes>, receiver: Written, arm: TypeId): Type {
    design();
}

export function fieldSlot(shapes: Shapes, scopes: mut<Scopes>, receiver: Written, position: uint32): Type {
    design();
}

export function storedField(shapes: Shapes, type: Type, owner: TypeId, position: uint32): Type {
    design();
}

export function itemSlot(shapes: Shapes, scopes: Scopes, container: Type, element: TypeId): Type {
    design();
}
