/** [lld]
 * At installation collect each distinct free parameter of the verified operand
 * in first-use order. A number or flag asks for its static value. A type or
 * type function asks for identity even when two applications share storage.
 * A computed literal has its own evaluation table. It is never an ordinary number
 * selected by the result type or an identity supplied by the first parameter.
 * At an invocation with element release, require End on its open element independently
 * of the container's mode and cleanup plan. Use the core operation's release rule.
 * Keep the exact selected effects and the order of first occurrence.
 * A checked explicit clone and a plain implicit copy on the same subject
 * ask different questions. They retain distinct identities even at one site.
 * The invocation of a checked clone contributes a Copy of its open subject at that site. No particular application supplies a method requirement there.
 * The subject of a conversion is its input when open and otherwise
 * the open destination. Preserve the other term and the direction.
 * Read the needs of every definition from its joined body, and the fields and heads of its class.
 * A named union or record contributes one field per alternative or member of its
 * checked alias template. Use the same zero-based FieldSite, nested Shape, End and
 * structural Copy as an owned class field. An anonymous shape creates no owner.
 * Give the types that spell each interface member signature Shape needs on
 * its contract. A type mentioning a member parameter belongs to that member
 * instead. Keep the member declaration and the input or result on HeadSite.
 * One walk in source order over the function and then its arrows. Read only expressions, bindings,
 * statements and exits that exist already with their open types and call keys.
 * A need without a parameter in its subject is none. A subject with a parameter that stands in a closed
 * place, as in the address of a declared function, is one.
 * Copy: a selected copy or an owned field copied by the class's structural or implicit copy.
 * End: an owned field or a slot whose end the joined body has. Field operations belong to
 * the declaration even when every construction and destruction occurs in closed code.
 * Lend: an input, a stored loan or a result whose open type is a loan of a term with a parameter.
 * Shape: each term with a parameter that a field, a head, a local or an operation writes. The bare
 * parameter is no Shape. Include each nested application that writes a declaration with its own
 * requirements, even if no operation of the definition reads its fields.
 * A type question depends on the whole subject and on its tested pattern.
 * Retain the question when either is open, including a closed union tested against
 * an open alternative. Preserve the nominal list independently of a predicate.
 * Number the needs by declaration, then in the order of their first site. Nothing of it depends on the
 * order in which applications were found.
 */
import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { AliasUse, TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { borrow, origins, owned, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Computed, SymbolicLiteral } from "../control/events.js";
import type { Written } from "../publication/written.js";
import type { Selection } from "../publication/select.js";
import type { Fact, Need, NeedId, Site } from "./need.js";

/** [lld] Equality of the operation, independent of the declaration and occurrence. */
export function sameFact(program: Program, a: Fact, b: Fact): boolean {
    design();
}

/** [lld] An alternatives test names the stored type of its checked
 * place. A preceding narrowing changes which arms can reach this point
 * but does not change the value that carries the tag. Predicate tests
 * retain their checked view. A structural predicate names the condition
 * Fields, whose record identifies the requested field names and types.
 * Use the whole partition for a closed supplier.
 * Give mixed disposal one identity distinct from both kinds of type test.
 * Attach it to the handoff of the written Start, with the operand's open type. */
export class Question {
    readonly predicate: TypeId | null;
    readonly alternatives: IdList<TypeRow>;
    constructor(predicate: TypeId | null, alternatives: owned<IdList<TypeRow>>) {
        design();
    }
}

export class Needs {
    /** [lld] One selected structural family table for requirements and grouping. */
    readonly sources: Uint32Vector;
    /** [lld] Recover the named template from the definition pattern, even
     * when no alias application was written at this occurrence. The
     * arguments of that template must be projected from the occurrence. */
    alias(program: Program, type: TypeId): AliasUse | null {
        design();
    }
    readonly written: origins<Written, program | selected>;

    /** [lld] Need ids are contiguous in declaration order. */
    count(): uint32 {
        design();
    }

    constructor(program: Program, selected: Selection) {
        design();
    }
    test(test: uint32): borrow<Question, this> {
        design();
    }

    /** [lld] Direct reference to the Constant need for this operand, including
     * distinct operands used at one point. Function addresses use Call. */
    /** [lld] The requirements of a computed operand in parameter order. A closed operand has none. */
    inputs(value: Computed): borrow<IdList<Need>, this> {
        design();
    }

    literal(own: DeclarationId, literal: SymbolicLiteral): NeedId | null {
        design();
    }

    at(id: NeedId): borrow<Need, this> {
        design();
    }
    of(own: DeclarationId): IdList<Need> {
        design();
    }
    /** [lld] All needs of one site. A call of `make<T>(value)` can have Call, Shape and End at once. */
    here(own: DeclarationId, site: Site): IdList<Need> {
        design();
    }
}
