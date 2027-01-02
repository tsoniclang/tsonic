/** [lld] Which parameter of the written body a declared type names. */
import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { type uint32 } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

/** [lld] Follow declaration positions. A fixed type may coincide with the first substitution of a type variable, as may two unrelated substitutions. */
export function variablePosition(link: Link, source: TypeId, owner: TypeId | null): uint32 | null {
    design();
}

/** [lld] The same for the body that is written. */
export function parameterIndex(link: Link, source: TypeId): uint32 | null {
    design();
}

/** [lld] Whether an input or a result of this function shows a value of one of its own parameters: ReadOf[K, o]. */
export function variableLoan(link: Link, id: Id<InstanceKey>, source: TypeId | null): boolean {
    design();
}

/** [lld] Whether the source is a parameter of the class or function that is written. */
export function parameterType(link: Link, source: TypeId | null): boolean {
    design();
}

/** [lld] The name that the struct of this type gives a parameter: V in struct Row[K, V]. Null if the source is no parameter. */
export function parameterWord(link: Link, type: TypeId, source: TypeId): string | null {
    design();
}

/** [lld] A method input supplies the class parameter if it directly names that parameter and the receiver has neither a stored value of it nor loans. Decide by source position. A constructor always uses the enclosing struct parameters. */
export function suppliedPosition(link: Link, id: Id<InstanceKey>, position: uint32): boolean {
    design();
}
