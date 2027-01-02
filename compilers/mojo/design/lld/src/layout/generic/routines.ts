/** [lld] The body that is written for each function. Shared has one for all applications, with the declared types in it. */
import { design } from "../../../design.js";
import type { borrow, origins, uint32 } from "@platform/core";
import type { BodyId, InstanceKey } from "@core/storage/key";
import type { Id } from "@base/identity/id";
import type { DeclarationId } from "@names/declarations/declaration";
import type { Program } from "@program/rows/program";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Requirements } from "@program/targets/needs/carry";
import type { WrittenDefinition, WrittenDefinitions } from "@program/targets/needs/supply";
import type { Selection } from "@program/targets/publication/select";

export class Routines {
    constructor(program: Program, selected: Selection, requirements: Requirements, written: WrittenDefinitions) {
        design();
    }
    count(): uint32 {
        design();
    }
    identity(number: uint32): BodyId {
        design();
    }
    /** [lld] The number of the body that stands for this one. Equal for all applications of a declaration. */
    first(number: uint32): uint32 {
        design();
    }
    /** [lld] The function around an arrow, and any other function itself. */
    root(number: uint32): Id<InstanceKey> {
        design();
    }
    /** [lld] The declaration that owns the parameters. Null outside of a generic function or class. */
    owner(number: uint32): DeclarationId | null {
        design();
    }
    /** [lld] The place of an arrow in its function. Zero for the function. */
    path(number: uint32): uint32 {
        design();
    }
    /** [lld] Null for a function that no application reaches. */
    find(declaration: DeclarationId): uint32 | null {
        design();
    }
    definition(number: uint32): origins<WrittenDefinition, this> {
        design();
    }
    /** [lld] The only body that the writer reads on the host. Its expressions, bindings and fields have the declared types. */
    body(number: uint32): borrow<SelectedBody, this> {
        design();
    }
    /** [lld] One body serves all applications, so it takes the executor if the declared contract of one of its needs can use it. */
    needsExecutor(number: uint32): boolean {
        design();
    }
}
