import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { type Carrier } from "@types/rows/carrier";
import { type Kind } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export class Element implements ImplicitlyCopyable {
    readonly id: TypeId;
    readonly kind: Kind;
    readonly spelling: string;
    readonly pointer: boolean;
    readonly managedOrigin: boolean;

    constructor(id: TypeId, kind: Kind, spelling: string, pointer: boolean, managedOrigin: boolean) {
        design();
    }
}

export function carrierType(row: Carrier, element: Element): string {
    design();
}
