/** [lld]
 * The facts about a generic definition, and what a target answers to them. The list of facts is closed.
 * A fact names something in the source. It never names a target, a library or an ability of a language.
 * One need is one definition, one fact and one subject. Several sites can have the same need.
 * See definitions.md.
 */
import { design } from "../../../design.js";
import type { Id } from "../../../base/identity/id.js";
import type { BindingRef, ExpressionRef, Point } from "../../../core/bodies/structure.js";
import type { Arithmetic, Compare, Convert, Unary } from "../../../core/operations/compute.js";
import type { InstanceKey, RequirementKey } from "../../../core/storage/key.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";

export type NeedId = Id<Need>;
export type RequirementId = Id<Requirement>;

/** [lld] A field of a class or record, by its position in the declaration. */
export class FieldSite implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        design();
    }
}

/** [lld] The list of inputs and the result. */
export class HeadSite implements ImplicitlyCopyable {}

/** [lld] One step of the cleanup at one exit of the joined body. */
export class ExitSite implements ImplicitlyCopyable {
    readonly entry: uint32;
    readonly step: uint32;
    constructor(entry: uint32, step: uint32) {
        design();
    }
}

/** [lld]
 * Where a need stands. The path is zero in the function itself and otherwise one more than the number
 * of the arrow in the whole template. That number stays when an application drops another arrow.
 */
export class Site implements ImplicitlyCopyable {
    readonly path: uint32;
    readonly at: ExpressionRef | BindingRef | Point | ExitSite | FieldSite | HeadSite;
    constructor(path: uint32, at: ExpressionRef | BindingRef | Point | ExitSite | FieldSite | HeadSite) {
        design();
    }
}

/** [lld] A call of a bound member, a declared function or native operation, or a function value by its type. */
export class Call implements ImplicitlyCopyable {
    readonly callee: RequirementKey | InstanceKey | TypeId;
    constructor(callee: RequirementKey | InstanceKey | TypeId) {
        design();
    }
}

/** [lld] The checked operation with its rounding and its check. `second` is the other type of a conversion or of two operands. */
export class Operate implements ImplicitlyCopyable {
    readonly operation: Arithmetic | Unary | Compare | Convert;
    readonly second: TypeId | null;
    constructor(operation: Arithmetic | Unary | Compare | Convert, second: TypeId | null) {
        design();
    }
}

export class Copy implements ImplicitlyCopyable {}

export class End implements ImplicitlyCopyable {}

/** [lld] A loan of the subject that an input takes, a place keeps or the result returns. */
export class Lend implements ImplicitlyCopyable {
    readonly writes: boolean;
    constructor(writes: boolean) {
        design();
    }
}

/** [lld] A number, a flag or the identity of a type, known at compile time for each application. */
export class Constant implements ImplicitlyCopyable {
    readonly identity: boolean;
    constructor(identity: boolean) {
        design();
    }
}

export class Shape implements ImplicitlyCopyable {}

/** [lld] The test that keeps or drops statements. An ordinary condition on a number is no choice. */
export class Choice implements ImplicitlyCopyable {
    readonly point: Point;
    constructor(point: Point) {
        design();
    }
}

export type Fact = Call | Operate | Copy | End | Lend | Constant | Shape | Choice;

/** [lld]
 * `subject` is a term as the source of this definition writes it. Keep the sites in source order.
 * `own` is the declaration: a function, method, class or record alias.
 */
export class Need {
    readonly own: DeclarationId;
    readonly fact: Fact;
    readonly subject: TypeId;
    readonly sites: List<Site>;
    constructor(own: DeclarationId, fact: Fact, subject: TypeId, sites: owned<List<Site>>) {
        design();
    }
}

/** [lld] The name of a heading in the design of the target. An architecture test compares the two. */
export class Rule {
    readonly heading: string;
    constructor(heading: string) {
        design();
    }
}

/** [lld] Level 1. */
export class Native implements ImplicitlyCopyable {}

/** [lld] Level 2. The rule says why level 1 fails. */
export class Parameter implements ImplicitlyCopyable {
    readonly rule: Id<Rule>;
    constructor(rule: Id<Rule>) {
        design();
    }
}

/** [lld] Level 3. The first rule says why level 1 fails, the second why level 2 fails. Never for a class. */
export class Separate implements ImplicitlyCopyable {
    readonly first: Id<Rule>;
    readonly second: Id<Rule>;
    constructor(first: Id<Rule>, second: Id<Rule>) {
        design();
    }
}

export type Answer = Native | Parameter | Separate;

/** [lld] What the caller passes at this call for that requirement of the called definition. It refers to both and copies no type. */
export class Through implements ImplicitlyCopyable {
    readonly call: Site;
    readonly requirement: RequirementId;
    constructor(call: Site, requirement: RequirementId) {
        design();
    }
}

/** [lld]
 * What the head of a definition has to have. `place` is the definition itself or its class.
 * `need` is the need that began it, in this definition or in one that it calls.
 * Two requirements of a definition are one if `need`, `place` and `subject` are the same.
 */
export class Requirement {
    readonly own: DeclarationId;
    readonly place: DeclarationId;
    readonly need: NeedId;
    readonly subject: TypeId | Through;
    readonly answer: Answer;
    constructor(
        own: DeclarationId,
        place: DeclarationId,
        need: NeedId,
        subject: TypeId | Through,
        answer: Answer,
    ) {
        design();
    }
}
