import { design } from "../../design.js";
import type { Shapes } from "../layout/size.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { Transport } from "../tree/binding.js";
import type { Type } from "../tree/type.js";

export function unmanaged(program: Program, layout: mut<Layout>, id: TypeId): Type | null {
    design();
}

export class Arguments {
    types: string[];
    values: uint32[];
    constructor() {
        design();
    }

    method(name: string): string {
        design();
    }
}

export function argumentsOf(program: Program, layout: mut<Layout>, row: External): Arguments | null {
    design();
}

export function arrayArguments(shapes: Shapes, row: External, element: TypeId | null, args: mut<Arguments>): void {
    design();
}

export function range(program: Program, layout: mut<Layout>, id: TypeId): Transport | null {
    design();
}

export function storedArgument(program: Program, owner: TypeId | null, id: TypeId): boolean {
    design();
}

/** [lld] Require the receiver as sole origin and sole input of a borrowed native field. Keep scalar reads by value. A field address uses the actual CLR ref return of the accessor. Its source grant still governs reads and writes. */
export function storedResult(program: Program, layout: mut<Layout>, row: External): Transport | null {
    design();
}

export function storedInput(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    design();
}

export function direct(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    design();
}

export function bufferResult(program: Program, layout: mut<Layout>, id: TypeId): Transport | null {
    design();
}
