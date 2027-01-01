import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Parameter, SignatureInput } from "../../tree/type.js";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";

/** [lld] Use the executor selected by the driver. Only a demanding call has an executor to supply. */
export function loopInput(link: mut<Link>): SignatureInput {
    design();
}

/** [lld] Name the implicit executor with the ordinary temporary allocator. */
export function loopParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>): ExpressionId {
    design();
}

/** [lld] Keep a protocol input for the empty case as well as the executor case. */
export function frameInput(link: mut<Link>, loan: boolean): SignatureInput {
    design();
}

/** [lld] Pass the selected executor or the empty value according to the protocol input. */
export function frameArgument(link: mut<Link>, loop: ExpressionId | null, loan: boolean): ExpressionId {
    design();
}

/** [lld] Closing needs an executor if either the body or the release of its result needs one. */
export function closeLoan(link: Link, body: uint32): boolean {
    design();
}

/** [lld] Keep the protocol keyword loop and the same input convention as the corresponding argument. */
export function frameParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>, loan: boolean): ExpressionId {
    design();
}
