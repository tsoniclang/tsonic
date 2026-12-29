/** [lld]
 * Owns: Expression children U, bound call targets C and suspension answers W
 * Excludes: Expression recovery from verification steps
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, origins, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { CompareSubject, NumericConversion, NumericOperation, Relation } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ConstantId } from "../storage/constant.js";
import type { BodyId, DeliveryId, ExternalId, ModuleConstantId } from "../storage/key.js";
import type { BindingRef, Point } from "./structure.js";

export class Literal implements ImplicitlyCopyable {
    readonly constant: ConstantId;

    constructor(constant: ConstantId) {
        design();
    }
}

export class Read implements ImplicitlyCopyable {
    readonly root: BindingRef | ModuleConstantId;

    constructor(root: BindingRef | ModuleConstantId) {
        design();
    }
}

export class Field implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class ArmValue implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class Element<U> {
    readonly selector: origins<U, selector>;
    readonly bounds: Point;

    constructor(selector: owned<U>, bounds: Point) {
        design();
    }
}

export class ThroughLoan implements ImplicitlyCopyable {}

export class Projection<U> {
    readonly base: origins<U, base>;
    readonly part: origins<Field | ArmValue | Element<U> | ThroughLoan, part>;

    constructor(base: owned<U>, part: owned<Field | ArmValue | Element<U> | ThroughLoan>) {
        design();
    }
}

export class TypeTest<U> {
    readonly value: origins<U, value>;
    readonly types: List<TypeId>;

    constructor(value: owned<U>, types: owned<List<TypeId>>) {
        design();
    }
}

export class Cast<U> {
    readonly value: origins<U, value>;
    readonly numeric: NumericConversion | null;
    readonly delivery: DeliveryId | null;

    constructor(value: owned<U>, numeric: NumericConversion | null, delivery: DeliveryId | null) {
        design();
    }
}

export class Scalar<U> {
    readonly left: origins<U, left>;
    readonly operation: NumericOperation;
    readonly right: origins<U | null, right>;

    constructor(left: owned<U>, operation: NumericOperation, right: owned<U | null>) {
        design();
    }
}

export class Negate<U> {
    readonly value: origins<U, value>;

    constructor(value: owned<U>) {
        design();
    }
}

export class Compare<U> {
    readonly left: origins<U, left>;
    readonly relation: Relation;
    readonly subject: CompareSubject;
    readonly right: origins<U, right>;

    constructor(left: owned<U>, relation: Relation, subject: CompareSubject, right: owned<U>) {
        design();
    }
}

export class Conditional<U> {
    readonly test: origins<U, test>;
    readonly yes: origins<U, yes>;
    readonly no: origins<U, no>;

    constructor(test: owned<U>, yes: owned<U>, no: owned<U>) {
        design();
    }
}

export class ShortCircuit<U> {
    readonly left: origins<U, left>;
    readonly decisive: boolean;
    readonly right: origins<U, right>;

    constructor(left: owned<U>, decisive: boolean, right: owned<U>) {
        design();
    }
}

export class Coalesce<U> {
    readonly left: origins<U, left>;
    readonly fallback: origins<U, fallback>;

    constructor(left: owned<U>, fallback: owned<U>) {
        design();
    }
}

export class Initializer<U> {
    readonly position: uint32;
    readonly value: origins<U, value>;
    readonly install: Point;

    constructor(position: uint32, value: owned<U>, install: Point) {
        design();
    }
}

/** [lld] Evaluate one list spread, append by its selected access and reserve the remaining individual elements. */
export class AppendRange<U> {
    readonly source: origins<U, source>;
    readonly remaining: uint32;
    readonly install: Point;

    constructor(source: owned<U>, remaining: uint32, install: Point) {
        design();
    }
}

/** [lld] Bind the source once even when a later field replaces all of its public fields. */
export class FieldGroup<U> {
    readonly source: origins<U, source>;
    readonly binding: BindingRef;
    readonly fields: List<Initializer<U>>;

    constructor(source: owned<U>, binding: BindingRef, fields: owned<List<Initializer<U>>>) {
        design();
    }
}

/** [lld] Each part is visited in source order. A spread may install zero, one or many members. */
export type ConstructionPart<U> = Initializer<U> | AppendRange<U> | FieldGroup<U>;

export class Construct<U> {
    readonly receiver: BindingRef;
    readonly parts: List<ConstructionPart<U>>;
    readonly complete: Point;

    constructor(receiver: BindingRef, parts: owned<List<ConstructionPart<U>>>, complete: Point) {
        design();
    }
}

export class Fill<U> {
    readonly count: origins<U, count>;
    readonly value: origins<U, value>;

    constructor(count: owned<U>, value: owned<U>) {
        design();
    }
}

export class Interpolate<U> {
    readonly parts: List<U>;

    constructor(parts: owned<List<U>>) {
        design();
    }
}

export class FunctionValue<U> {
    readonly functionId: BodyId | ExternalId;
    readonly captures: List<U>;

    constructor(functionId: BodyId | ExternalId, captures: owned<List<U>>) {
        design();
    }
}

export class Call<U, C> {
    readonly target: origins<C, target>;
    readonly callee: origins<U | null, callee>;
    readonly receiver: origins<U | null, receiver>;
    readonly inputs: List<U>;
    readonly handoff: Point;
    readonly invoke: Point;

    constructor(
        target: owned<C>,
        callee: owned<U | null>,
        receiver: owned<U | null>,
        inputs: owned<List<U>>,
        handoff: Point,
        invoke: Point,
    ) {
        design();
    }
}

export class Start<U> {
    readonly task: origins<U, task>;
    readonly background: boolean;

    constructor(task: owned<U>, background: boolean) {
        design();
    }
}

export class Wait<U, W> {
    readonly task: origins<U, task>;
    readonly waiting: origins<W, waiting>;

    constructor(task: owned<U>, waiting: owned<W>) {
        design();
    }
}

export type ExpressionKind<U, C, W> =
    | Literal
    | Read
    | Projection<U>
    | TypeTest<U>
    | Cast<U>
    | Scalar<U>
    | Negate<U>
    | Compare<U>
    | Conditional<U>
    | ShortCircuit<U>
    | Coalesce<U>
    | Construct<U>
    | Fill<U>
    | Interpolate<U>
    | FunctionValue<U>
    | Call<U, C>
    | Start<U>
    | Wait<U, W>;
