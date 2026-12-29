/** [lld]
 * Owns: Prove a common observation and distinct alternatives of consecutive choices
 * Excludes: Native case labels or jumps
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Block } from "../../core/storage/block.js";
import { type ConstantId } from "../../core/storage/constant.js";
import { type PlaceId } from "../../core/storage/place.js";
import { type ImplicitlyCopyable, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import { type Nesting } from "./nesting.js";

export class Branch implements ImplicitlyCopyable {
    readonly choice: OperationId;
    readonly test: OperationId;
    readonly value: PlaceId;
    readonly key: ConstantId | TypeId;
    readonly body: Block;

    constructor(choice: OperationId, test: OperationId, value: PlaceId, key: ConstantId | TypeId, body: Block) {
        design();
    }
}

export class Chain {
    readonly otherwise: Block;

    constructor(branches: owned<List<Branch>>, otherwise: Block) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(index: uint32): Branch {
        design();
    }
}

export function chain(program: Program, code: Verified, nesting: Nesting, choice: OperationId): Chain | null {
    design();
}
