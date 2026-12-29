/** [lld]
 * Owns: constant to value, copy of a value, zero value of a type
 */

import { design } from "../../design.js";
import { AggregateConstant, type Constant, type ConstantId } from "../../core/storage/constant.js";
import { type mut } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "./account.js";
import type { Memory } from "./memory.js";
import { Prohibited } from "./outcome.js";
import type { Source } from "./source.js";
import { Cell, type Value } from "./value.js";

export function isUnion(types: Types, type: TypeId): boolean {
    design();
}

export function zeroOf(types: Types, type: TypeId): Cell | null {
    design();
}

export function armOf(source: Source, union: AggregateConstant): TypeId {
    design();
}

export function flat(constant: Constant): Value | null {
    design();
}

export function valueOf(source: Source, memory: mut<Memory>, account: mut<Account>, id: ConstantId): Cell | null {
    design();
}

export type Copied = Cell | Prohibited | null;

export function copyOf(source: Source, memory: mut<Memory>, account: mut<Account>, cell: Cell): Copied {
    design();
}
