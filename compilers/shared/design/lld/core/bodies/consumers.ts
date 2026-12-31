/** [lld]
 * For an arithmetic consumer, including the compute step of an Update, match operator,
 * domain and policy to the published operation. Reject a mismatch even if this writer
 * would print both choices identically.
 * Owns: binding the consuming operations of a phase to the child operands in written order.
 * Excludes: constructing the parent forest or selecting loan duration.
 */
import { design } from "../../design.js";
import type { IdList } from "../../base/identity/list.js";
import type { List } from "../../platform/list.js";
import type { mut } from "../../platform/core.js";
import type { OperationRow } from "../operations/operation.js";
import type { PlaceId } from "../storage/place.js";
import type { ExpressionRef, Occurrence, Point } from "./structure.js";
import type { Use, Verified } from "./verified.js";
import type { Child, Site } from "./links.js";
import type { OperandSources } from "./operands.js";

/** [lld] One row per expression. Give each operand its parent, child role and verified uses. */
export class InputUse {
    parent: Occurrence | null;
    edge: Child | null;
    readonly observation: Point;
    uses: IdList<Use>;
    place: PlaceId | null;
    joined: boolean;

    /** [lld] Prefer the observation, then the last selection, then the first phase. */
    constructor(node: ExpressionRef, site: Site) {
        design();
    }

    /** [lld] Keep a shared place only while all supplied places agree. */
    location(this: mut<InputUse>, place: PlaceId): void {
        design();
    }
}

/** [lld]
 * Skip address selectors and account separately for a saved left
 * operand and the receiving list. Bind reached operands to children
 * in order. A Join or ArrayBuild consumes the entire assigned group
 * once. Check its arity and each producer, including repeated equal
 * inputs. Reject a missing, extra or mismatched operand.
 * At record assembly only writes take children. Complete changes the
 * receiver after the last field and never consumes another child.
 */
export function bindOperands(
    code: Verified,
    sources: OperandSources,
    consumers: List<Child>,
    operations: IdList<OperationRow>,
    inputs: mut<List<InputUse>>,
): boolean {
    design();
}
