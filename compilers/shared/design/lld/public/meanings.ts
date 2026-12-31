/** [lld]
 * Owns: Read committed expression and call identities and print their original types
 * Excludes: Type inference, call selection and instantiation
 */
import { design } from "../design.js";
import type { InspectionView } from "./inspect.js";
import type { uint32, owned, mut } from "../platform/core.js";
import type { List } from "../platform/list.js";

export class ContextRow {
    instance: uint32 | null;
    specialized: boolean;
    receiver: uint32 | null;
    actuals: List<uint32>;
    readonly index: uint32;
    readonly owner: uint32;
    readonly type: uint32;
    readonly call: CallRow | null;

    constructor(index: uint32, owner: uint32, type: uint32, call: owned<CallRow | null>) {
        design();
    }
}

export class CallRow {
    instance: uint32 | null;
    readonly dispatch: string;
    readonly declaration: uint32 | null;
    readonly signature: uint32;
    readonly receiver: uint32 | null;
    actuals: List<uint32>;

    constructor(dispatch: string, declaration: uint32 | null, signature: uint32, receiver: uint32 | null) {
        design();
    }
}

export class OriginRow {
    readonly input: uint32 | null;
    readonly carried: boolean;
    readonly depth: uint32 | null;
    readonly access: string;
    readonly extent: string;
    path: List<uint32>;
    stored: uint32 | null;
    constructor(input: uint32 | null, carried: boolean, depth: uint32 | null, access: string, extent: string) {
        design();
    }
}

export class ConditionRow {
    readonly name: string;
    inputs: List<uint32>;

    constructor(name: string) {
        design();
    }
}

export class TypeInfoRow {
    readonly form: string;
    readonly text: string;
    declaration: uint32 | null;
    base: uint32 | null;
    conditions: List<ConditionRow>;
    parts: List<uint32>;
    modes: List<string>;
    resultAccess: string | null;
    origins: List<OriginRow>;
    head: uint32 | null;
    result: uint32 | null;
    members: List<MemberRow>;

    constructor(form: string, text: string) {
        design();
    }
}

export class MemberRow {
    readonly name: string;
    readonly declaration: uint32 | null;
    readonly type: uint32 | null;

    constructor(name: string, declaration: uint32 | null, type: uint32 | null) {
        design();
    }
}

export function inspectionContexts(view: InspectionView, node: uint32): List<ContextRow> | null {
    design();
}

// [lld] Apply the receiver arguments to a declared member using the signature owner's cache.
export function inspectionMemberType(view: mut<InspectionView>, receiver: uint32, template: uint32): uint32 | null {
    design();
}

// [lld] Read the scalar base and predicate from the checked refinement.
// [lld] An open BaseProjection has kind base and its subject as its sole part.
// [lld] Read the projected type of each closed context as supplied by the type table.
// Keep fixed inputs in order and omit each occurrence of the base value.
export function inspectionType(view: InspectionView, type: uint32): TypeInfoRow | null {
    design();
}
