/** [lld] A nullable borrowed pointer has an inferred origin in the native signature. Require Optional[Pointer[Failure, _]] for a nullable read of an error. A fixed erased origin does not match. */
import { NativeOrigins } from "../layout/loan.js";
import { design } from "../../design.js";
import { ClassLayout } from "@core/storage/layout";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { SuppliedLinks } from "./links.js";

export class ExternalInput implements ImplicitlyCopyable {
    readonly convention: string;
    readonly type: string;

    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly projected: boolean;

    constructor(convention: string, type: string, callback: boolean, listOfCallbacks: boolean, projected: boolean) {
        design();
    }
}

export class ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly declaringClass: string | null;
    readonly constructs: boolean;
    readonly method: boolean;
    readonly intrinsic: boolean;
    // Whether the runtime supplies the function by the rule of its declaration.
    readonly runtime: boolean;
    readonly fails: boolean;
    inputs: List<ExternalInput>;
    readonly result: ExternalInput;
    /** [lld] Include providers of loans stored in a native result, even for a value return. */
    readonly providers: List<uint32>;
    readonly rawSpan: boolean;

    /**
     * [lld] Give each input and the result the form that a native file has to declare. A class without a body appears
     * under the name of the struct that names links to its id, because two classes can bind one struct. A class that no
     * file supplies keeps its declared name.
     */
    constructor(program: Program, names: SuppliedLinks, external: External) {
        design();
    }
}

export function encodedField(program: Program, type: TypeId): string | null {
    design();
}

export class ExternalField implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: string;
    readonly start: uint32;

    constructor(name: string, type: string, start: uint32) {
        design();
    }
}

export class ExternalType {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    /** [lld] After the source arguments spell the required origin modes as @ImmOrigin then @MutOrigin in the expected signature. */
    readonly origins: NativeOrigins;
    readonly parameters: uint32;
    readonly identity: boolean;
    readonly receiver: string;
    fields: List<ExternalField>;

    /** [lld] Name the receiver after the linked struct, as in ExternalSite. */
    constructor(program: Program, names: SuppliedLinks, id: string, layout: ClassLayout) {
        design();
    }
}

export function moduleValue(program: Program, type: TypeId): string {
    design();
}

export function externalSites(program: Program): List<ExternalSite> {
    design();
}

export function externalTypes(program: Program): List<ExternalType> {
    design();
}
