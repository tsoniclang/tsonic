import type { Subject } from "@program/targets/parameters/subject";
import type { TypeId } from "@types/rows/type-rows";
import type { Shapes } from "./size.js";
import type { Type } from "../tree/type.js";
import { design } from "../../design.js";

/** [lld] A type as its declaration writes it, and as it is in the body to write. Both are walked together. */
export class Written implements ImplicitlyCopyable {
    readonly declared: TypeId | null;
    readonly type: TypeId;
    constructor(declared: TypeId | null, type: TypeId) {
        design();
    }
}

/** [lld] The parameters in scope with their native names, without an entry for a position that the body depends on. */
export class Scope {
    constructor(subject: Subject, names: owned<string[]>, policies: owned<string[]>) {
        design();
    }
}

/** [lld]
 * The native type of a slot. This is the only function that spells a type. A variable gives its name
 * and policy. A container, an application and a union spell their parts first and put them in. Without a
 * scope or a declared type every part is closed. For every open form and its arguments the spelling of
 * the closed type equals the open spelling with the arguments put in.
 */
export function slotType(shapes: Shapes, scope: Scope | null, written: Written): Type {
    design();
}

/** [lld] Whether the open form can be written so. A field that cannot gets an extra parameter, a signature a second body with the limit "native form of a signature". */
export function spellable(shapes: Shapes, written: Written): boolean {
    design();
}

/** [lld] The type arguments of an application or a call, then the policies, then the extra types. */
export function argumentTypes(shapes: Shapes, scope: Scope | null, owner: Written): Type[] {
    design();
}
