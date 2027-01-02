/** [lld] Print a named compile-time argument with its formal name, equals sign and recursively written type. */
/** [lld] A type of a saved indirect place names its pointee with [] inside type_of. Do not read it at runtime. */
/** [lld] Print the carried origin on the type of the binding or its optional payload. Use the arm parameter name on a read view. */
/** [lld] Print origin_of over the header bindings in shared order, including a native self once. Use ImmOrigin to narrow a change origin to read. */
/** [lld] Print the origin of the actual view of an interior field. StringSpan borrows its bytes and Pointer borrows its place. */
/** [lld] Print a returned reference with its explicit origin followed by the referent. */
/** [lld] Use the same allocated name at every type parameter reference, qualified by Self inside its owner. */
import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import { type borrow, type mut } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import type { Run } from "../tree/run.js";
import type { Tree } from "../tree/tree.js";
import { type Convention, type Type } from "../tree/type.js";
import { Names } from "./names.js";
import { Writer } from "./writer.js";

export class TypePrinter {
    readonly tree: borrow<Tree>;
    names: Names;
    out: Writer;

    constructor(tree: Tree) {
        design();
    }

    name(this: mut<TypePrinter>, binding: Id<Binding>): void {
        design();
    }
    intrinsic(this: mut<TypePrinter>, name: string): void {
        design();
    }

    type(this: mut<TypePrinter>, id: Id<Type>): void {
        design();
    }

    types(this: mut<TypePrinter>, inputs: Run<Type>): void {
        design();
    }

    convention(this: mut<TypePrinter>, convention: Convention): void {
        design();
    }

    raises(this: mut<TypePrinter>, error: Id<Type> | null): void {
        design();
    }
}
