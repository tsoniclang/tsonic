import type { BindingRef } from "@core/bodies/structure";
/** [lld] Follow a plain optional injection to its supplying use. Neither its temporary nor an injected null is a new source of the loan. */
import type { CallSignature } from "@core/storage/signature";
/** [lld]
 * Owns: The origin of a loan that several branches can supply, and the one cast to a proven origin.
 * A branch already in optional form can supply a read loan just like its present arm. Use the selected origins of a call or the support of the place. The absent branch supplies no owner.
 * A saved read through a local reference names the reference. A local optional pointer supplies type_of(local.value()).origin, including on paths where it is empty. This is a type query and never reads an absent payload. Stop at a second indirection and use the declared support instead.
 * The present arm of a saved optional pointer has the origin of its payload. Its arm projection does not cross another loan.
 * Follow the reachable arms of a nested choice before either runs. A tagged read uses the suppliers of the selected places before injection, leaving the conversion to the union writer.
 * For an owned record whose only origin is its read parameter, follow each carried result through the selected call inputs. Ignore absence, including under an optional injection or a coalescing expression.
 * Excludes: The owner of a returned loan, which returning.ts selects, and the variable of the choice.
 */

import type { Tree } from "../../tree/tree.js";
import type { CapturedOrigins } from "../types/receiver.js";
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { Call, FunctionValue } from "@core/bodies/expressions";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Held } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import type { Reading } from "../frame/source.js";

/** [lld] Collect the places that one loan can refer to. An input or an owned local, or a field inside it, names itself through Use.place. Take every other place from Use.support. The path of a lent input starts with its loan, which lasts as long as the function. A span names the origin of its bytes: left.origin. Follow the fields of a place up to the first element or payload, so that a loan of self.rows excludes no other field. A loan behind a stored one has the origin parameter of its record. Without a name for every supplier, or for a change, the erased origin stays: Mojo refuses two elements of one list for change in one call. */
/** [lld] For a stable read reference, a field, saved index or arm of the owner keeps the reference origin. For a read companion, use the projected origin of its active arm, including a read field tied to that arm. Never cross a further loan on an ordinary path. */
export class Owners {
    constructor(mode: PassingMode) {
        design();
    }

    branch(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use, type: TypeId, source: TypeId): void {
        design();
    }

    /** [lld] Take the supplier of a call from each original position in its result binding. A carried origin belongs to the record at that position. */
    call(
        this: mut<Owners>,
        reading: Reading,
        frame: mut<Frame>,
        call: Call<Use, Invocation>,
        signature: CallSignature,
    ): void {
        design();
    }

    /** [lld] For a read stored in a step local all backing fields must belong to the suspension frame. Use the fields through self, never the caller or the task handle. For a read callback stored at function entry, every supporting place must already be an input or a plain field of it. A fixed reference can name its initial input place. Ignore the home itself, which stores the callback. A local owner, a changed reference or an unknown supplier prevents the use of an entry origin. */
    entry(this: mut<Owners>, reading: Reading, frame: mut<Frame>, id: BindingRef): Id<Type> | null {
        design();
    }

    /** [lld] A projection of a still unnamed call result takes its read suppliers from the temporary's whole storage support. A cell input's pointer supplies its own origin. */
    add(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use): void {
        design();
    }

    /** [lld] A saved record supplies reader.origin_r. For a nested call follow its selected result binding. An interface built by lending its receiver takes the origin of that receiver. Never count the temporary of a call as a supplier. */
    carried(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use): void {
        design();
    }

    /** [lld] origin_of(self.rows, spare, reader.origin_r). A kept local is named itself and not by its content. Constants alone give the static origin. A read of a place that can change is immutable. */
    origin(link: mut<Link>): Id<Type> | null {
        design();
    }
}

/** [lld] Both are null in a suspended body, for a captured record with loans and for a supplier without a name. */
export function capturedOrigins(reading: Reading, frame: mut<Frame>, node: FunctionValue<Use>): CapturedOrigins {
    design();
}

/** [lld] Map the origins of the call signature to the receiver and inputs of this call. An owned record with only a read origin retains the same suppliers across the protected call. */
export function calledOrigin(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    mode: PassingMode,
    held: Held,
): Id<Type> | null {
    design();
}

/** [lld] within, withinmut or withintext with the proven origin. Mojo does not convert the origin of a list element or an optional payload to the one of its owner. */
export function grant(link: mut<Link>, origin: Id<Type>, value: ExpressionId, held: Held): ExpressionId {
    design();
}

/** [lld] The loan that all branches give: its type, its mode and the joined origin. */
export class JoinedLoan implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly mode: PassingMode;
    readonly origin: Id<Type>;

    constructor(type: TypeId, mode: PassingMode, origin: Id<Type>) {
        design();
    }
}

/** [lld] The loan of one branch. An optional result takes its arm or None, and Mojo makes the optional. */
export function granted(link: mut<Link>, joined: JoinedLoan, source: TypeId, value: ExpressionId): ExpressionId {
    design();
}
/** [lld] Whether the origin names the value or an object that it is a field of. Mojo converts such a place by itself. Every other place gets the origin by a cast. */
export function covers(tree: Tree, origin: Id<Type>, value: ExpressionId): boolean {
    design();
}
