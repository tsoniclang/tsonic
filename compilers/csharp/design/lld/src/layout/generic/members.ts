import { design } from "../../../design.js";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import type { Member } from "@program/targets/needs/members";
import type { NeedId } from "@program/targets/needs/need";

/** [lld] The types of a member besides the one that answers: none, K and V of `Rule<K, V>`, the signature of a function with one body for each type of its argument, or the second operand. */
export const withNothing: uint32 = 0;
export const withContract: uint32 = 1;
export const withSignature: uint32 = 2;
export const withSecond: uint32 = 3;

/** [lld] One entry of the member table of shared, with its name in C#. A member of a bound has the one declaration of its interface. */
export class MemberRow implements ImplicitlyCopyable {
    readonly name: string;
    readonly need: NeedId;
    readonly contract: DeclarationId | null;
    readonly declaration: DeclarationId | null;
    readonly types: uint32;
    constructor(name: string, member: Member, types: uint32) {
        design();
    }
}

/** [lld] Shared numbers the questions. C# says through `MemberForms` which questions have no operator, property or runtime function, and which ones every type answers by a member of its own. It adds the name and nothing else. */
export class Members {
    constructor(program: Program, source: Definitions, requirements: Requirements, style: boolean) {
        design();
    }
    /** [lld] Whether a function names the types that answer, since a number, a text or a type of .NET answers too. */
    asked(number: uint32): boolean {
        design();
    }
    /** [lld] Whether a declaration names the interface of the member as a constraint. */
    bound(number: uint32): boolean {
        design();
    }
    /** [lld] Null for a need that no member answers, such as copy and end. */
    number(need: NeedId): uint32 | null {
        design();
    }
    at(number: uint32): MemberRow {
        design();
    }
    count(): uint32 {
        design();
    }
}
