import { design } from "../design.js";
import { type Kind } from "@types/domains/domains";
import { type Carrier } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";
import { type Scopes, Written } from "./scopes.js";
import { type Shapes } from "./size.js";

const owner: string = "global::Tsonic.Runtime.Owner";

export function plainType(kind: Kind): Type | null {
    design();
}

export function errorType(): Type {
    design();
}

/** [lld] Store the CLR object reference itself. Project the exact declaration at the native call. */
export function managedType(): Type {
    design();
}

export function slotName(type: Type): string {
    design();
}

export function armType(shapes: Shapes, type: TypeId): Type {
    design();
}

/** [lld]
 * The native type of a slot. This is the only function that spells a type. A variable gives its name
 * and policy. A container, an application and a union spell their parts first and put them in. Without a
 * scope or a declared type every part is closed. For every open form and its arguments the spelling of
 * the closed type equals the open spelling with the arguments put in.
 */
export function slotType(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
    design();
}

export function plainBinding(shapes: Shapes, type: TypeId): Type | null {
    design();
}

export function handleValue(shapes: Shapes, type: TypeId): Type | null {
    design();
}

/** [lld] Foreign for a class, ForeignValue over the CLR name of the struct for a struct owner. */
export function foreignType(shapes: Shapes, type: TypeId): Type {
    design();
}

export function carrierValue(shapes: Shapes, row: Carrier): Type {
    design();
}

export function itemType(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
    design();
}

export function itemPolicy(shapes: Shapes, item: Type): string {
    design();
}

export function storagePolicy(shapes: Shapes, item: Type): string {
    design();
}

export function elementEnd(shapes: Shapes, item: Type): string {
    design();
}

export function taskType(shapes: Shapes, type: TypeId): Type | null {
    design();
}

export class WorkForm {
    readonly owner: string;
    readonly runner: string;

    constructor(owner: string, runner: string) {
        design();
    }
}

export function workType(shapes: Shapes, scopes: Scopes | null, inner: Written, form: WorkForm): Type {
    design();
}

export function sequenceType(shapes: Shapes, type: TypeId): Type | null {
    design();
}

export function sequenceBlock(shapes: Shapes, type: TypeId): Type | null {
    design();
}

export function aggregateType(shapes: Shapes, type: TypeId): Type {
    design();
}

export function hookName(shapes: Shapes, type: TypeId): string {
    design();
}

/** [lld] The type arguments of an application or a call, then the policies, then the extra types. */
export function argumentTypes(shapes: Shapes, scopes: Scopes | null, written: Written): string[] {
    design();
}

/** [lld] The type and the policy of an element whose end needs the caller, or an empty text. The fact comes from the closed type too, because a class without parameters has no form that states it. */
function callerEnd(shapes: Shapes, item: Type, type: TypeId): string {
    design();
}
