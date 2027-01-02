/** [lld]
 * Number questions in first need order. A target asks for the native declarations
 * it uses. Neither target spelling nor the occurrence count participates in identity.
 * Index a member of a bound by its declaration, a test by its question and whether
 * it takes a union tag or a value, disposal separately,
 * and an overload by its source site and its whole open signature. Retain the
 * operation, wrapping policy, conversion direction and operand roles. Equality
 * and its negation use the same comparison. Type identity is one question.
 * A need outside these categories cannot be requested as a member.
 * For each member keep the first occurrence of every reached, closed subject
 * and contract in supply order. A direct type and a remapping have disjoint keys.
 * Retain positions in the original table so that the answer and its proof stay together.
 * An open construction or an excluded site supplies no closed answer.
 * The declaration order of the providers is independent of these uses.
 */
import { design } from "../../../design.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { borrow, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import type { Requirements } from "./carry.js";
import type { Need, NeedId } from "./need.js";
import type { Provider, Range } from "./range.js";

/** [lld] Ask once per declared need. For a requested member distinguish a bound from an ordinary function. */
export interface MemberForms {
    asks(need: Need, range: Range): boolean;
    bounded(need: Need, range: Range): boolean;
}

/** [lld] The first need and a plain word. Only a member of a bound has both declaration identities. */
export class Member {
    readonly need: NeedId;
    readonly contract: DeclarationId | null;
    readonly declaration: DeclarationId | null;
    readonly word: string;
    constructor(need: NeedId, contract: DeclarationId | null, declaration: DeclarationId | null, word: owned<string>) {
        design();
    }
}

/** [lld] Bound and function uses are independent. Keep a reference to every occurrence by its need number. */
export class Members {
    constructor(program: Program, requirements: Requirements, forms: MemberForms) {
        design();
    }
    count(): uint32 {
        design();
    }
    number(need: NeedId): uint32 | null {
        design();
    }
    at(number: uint32): borrow<Member, this> {
        design();
    }
    bound(number: uint32): boolean {
        design();
    }
    asked(number: uint32): boolean {
        design();
    }
    answers(number: uint32): borrow<List<uint32>, this> {
        design();
    }
    providers(number: uint32): borrow<List<Provider>, this> {
        design();
    }
}
