/** [lld]
 * Owns: The lifetimes of a signature, from the origins of its result.
 * Excludes: Inferring source obligations from uses or walking a body. The lifetimes of a struct, see lifetimes.
 */

import { design } from "../../design.js";
import type { Layout } from "./layout.js";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { ResultBinding } from "@types/rows/origins";
import type { IdList } from "@base/identity/list";
import type { CallSignature } from "@core/storage/signature";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";

export function originIndex(parameter: uint32 | null, receiver: boolean): uint32 {
    design();
}

/** [lld] The names of one input or of the result. A name counts from 1, and 0 stands for a lifetime that nobody names. */
export class LentNames implements ImplicitlyCopyable {
    /** [lld] The name of the address used to access the value. */
    readonly address: uint32;
    /** [lld] The first name of the content in Lending.name, and how many there are. It can outlive the address. */
    readonly first: uint32;
    readonly count: uint32;
    /** [lld] Whether one of the names of the content is not 0. */
    readonly content: boolean;

    constructor(address: uint32, first: uint32, count: uint32, content: boolean) {
        design();
    }

    /** [lld] The result borrows from this input, or the result has a loan. */
    bound(): boolean {
        design();
    }
}

/** [lld]
 * The lifetimes of one signature. The parts are the address and the contents of the result and of each input. Each origin joins the part of
 * the input with the part of the result that it lends to. What is joined with a part of the result has a name.
 *
 * The part of the result is found with ResultBinding.field and Field.step, the part of a carried origin with inputDepth or stored. A step
 * that names no field of the struct joins all parts.
 */
export class Lending {
    /** [lld] The inputs stand in the order of the native parameters, the receiver first. */
    constructor(layout: Layout, result: TypeId, binding: ResultBinding, inputs: IdList<TypeRow>, receiver: boolean) {
        design();
    }

    /** [lld] Give one name to everything. For a method of a trait whose result comes out of its receiver, and for a public wrapper that
     * holds its result. */
    merge(this: mut<Lending>): void {
        design();
    }

    /** [lld] How many names the signature declares. */
    count(): uint32 {
        design();
    }

    input(index: uint32): LentNames {
        design();
    }

    result(): LentNames {
        design();
    }

    /** [lld] One name of a content. */
    name(position: uint32): uint32 {
        design();
    }
}

/** [lld] The lifetimes of a selected call signature. Used by the interfaces and by the native functions. */
export function signatureLending(program: Program, layout: Layout, signature: CallSignature): Lending {
    design();
}
