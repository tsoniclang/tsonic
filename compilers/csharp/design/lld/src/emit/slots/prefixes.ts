import { design } from "../../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { type Verified } from "@core/bodies/verified";
import { Install } from "@core/bodies/release";
import type { Operation, OperationId } from "@core/operations/operation";
import { type Nesting } from "@program/reads/nesting";
import type { TypeId } from "@types/rows/type-rows";
import type { Shapes } from "../../layout/size.js";
import type { Routine } from "../../tree/routine.js";
import { SetFlag } from "../../tree/statement.js";

class Grant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly flag: uint32 | null;
    constructor(type: TypeId, flag: uint32 | null) {
        design();
    }
}

export class Prefixes {
    empty: Set<uint32>;
    skipFirst: Set<uint32>;
    writes: Map<uint32, Grant>;
    stores: Map<uint32, SetFlag>;

    constructor(code: Verified, shapes: Shapes, nesting: Nesting, routine: mut<Routine>) {
        design();
    }

    install(shapes: Shapes, code: Verified, work: Install, routine: mut<Routine>): boolean {
        design();
    }

    supplyEmpty(id: OperationId, operation: Operation, routine: mut<Routine>): boolean {
        design();
    }

    prepare(shapes: Shapes, code: Verified, id: OperationId, routine: mut<Routine>): void {
        design();
    }
}
