/** [lld]
 * Owns: all operations of a body in the order of the source
 * Excludes: execution order and the blocks of an operation, which are in `core/bodies/walk`
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { Block } from "../../core/storage/block.js";
import { type Body, type BodyRows } from "../../core/bodies/body.js";
import type { OperationRow } from "../../core/operations/operation.js";

export function written(body: Body | BodyRows, root: Block): IdList<OperationRow> {
    design();
}
