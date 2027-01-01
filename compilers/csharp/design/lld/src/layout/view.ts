import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { CallSignature } from "@core/storage/signature";

/** [lld] The identity of an emitted callable or interface dispatcher, shared by layout, invocation and emission. */
export function dispatchKey(type: uint32, slot: uint32 | null): string {
    design();
}

export function descriptorConversion(program: Program, from: TypeId, to: TypeId): boolean {
    design();
}

/** [lld] Read each Dispatch.callable(link) once. Use the supplied type and distinguish a body number from an external id. Ignore a non-callable link. Index each deliveryId by its receiving deliveryType, including converted views. Never invert dispatch nodes or reconstruct conversion paths. */
export class Alternatives {
    readonly selected: borrow<Selection, selected>;
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(selected: Selection) {
        design();
    }

    /** [lld] Register a concrete selected supplier once. No traversal of callee code or assignments. */
    add(this: mut<Alternatives>, type: uint32, id: uint32): void {
        design();
    }

    available(type: uint32): boolean {
        design();
    }

    requirement(program: Program, type: uint32, position: uint32): CallSignature {
        design();
    }
}
