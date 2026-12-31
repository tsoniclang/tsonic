/** [lld]
 * Owns: Typed values, places and selected operations
 * Excludes: Syntax productions
 * The predicate and lesson ranges belong to this observed expression. Each lesson points to the
 * subject of one stable place. It contains no global strengthening of the declaration domain.
 */

import type { Kind } from "../../types/domains/domains.js";
import type { SubjectId } from "../../types/formation/bounds.js";
import { design } from "../../design.js";
import type { OrderChoice } from "../../types/builtins/orders.js";
import type { Id } from "../../base/identity/id.js";
import type { RegionId } from "../../flow/regions.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { BuiltIn } from "../../types/builtins/operations.js";
import type { OpenNumber, OpenOperation } from "../../types/builtins/open-numbers.js";
import type { CompareSubject, NumericConversion, NumericOperation, Relation } from "../../types/domains/operators.js";
import type { Quotes } from "../../types/rows/type-rows.js";
import type { QuoteRef } from "../../types/formation/quotations.js";
import type { Partition, PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { Scalar } from "../../types/domains/value.js";
import type { FieldAt, Rights, SharedName } from "./field-rows.js";
import type { LocalId } from "./locals.js";
import type { Selected } from "./targets.js";

export type ExpressionId = Id<TypedExpression>;

export class ModuleRead implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly site: NodeId;
    readonly value: Scalar | string | null;

    constructor(position: uint32, site: NodeId, value: Scalar | string | null) {
        design();
    }
}

export class QuotedRead implements ImplicitlyCopyable {
    readonly source: QuoteRef;
    readonly declaration: NodeId;

    constructor(source: QuoteRef, declaration: NodeId) {
        design();
    }
}

export class Required implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly operand: ExpressionId;
    readonly made: boolean;

    constructor(first: uint32, operand: ExpressionId, made: boolean) {
        design();
    }
}

export class IdentityRead implements ImplicitlyCopyable {
    readonly subject: TypeId;
    constructor(subject: TypeId) {
        design();
    }
}

export class StaticRead implements ImplicitlyCopyable {
    readonly term: TypeId;
    readonly site: NodeId;

    constructor(term: TypeId, site: NodeId) {
        design();
    }
}

export class Read implements ImplicitlyCopyable {
    readonly local: LocalId;

    constructor(local: LocalId) {
        design();
    }
}

export class Building implements ImplicitlyCopyable {}

export class Projection implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly field: DeclarationId | null;
    readonly position: uint32;
    readonly name: uint32;
    readonly shared: SharedName | null;
    readonly rights: Rights;

    constructor(base: ExpressionId, at: FieldAt, shared: SharedName | null, rights: Rights) {
        design();
    }
}

export class Element implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly index: ExpressionId;
    readonly known: uint32 | null;
    readonly bound: TypeId | null;
    readonly rights: Rights;

    constructor(base: ExpressionId, index: ExpressionId, known: uint32 | null, bound: TypeId | null, rights: Rights) {
        design();
    }
}

export class ArrayValue implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly first: uint32;
    readonly count: uint32;
    readonly fill: boolean;

    constructor(element: TypeId, first: uint32, count: uint32, fill: boolean) {
        design();
    }
}

export class ListValue implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly first: uint32;
    readonly count: uint32;

    constructor(element: TypeId, first: uint32, count: uint32) {
        design();
    }
}

export class ListSource implements ImplicitlyCopyable {
    readonly list: ExpressionId;

    constructor(list: ExpressionId) {
        design();
    }
}

export class RecordPart implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly place: uint32 | null;
    readonly type: TypeId;

    readonly access: PassingMode;

    constructor(value: ExpressionId, place: uint32 | null, type: TypeId, access: PassingMode) {
        design();
    }
}

export class RecordValue implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}

export class RecordSource implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly lent: boolean;
    readonly first: uint32;
    readonly count: uint32;
    readonly leaves: boolean;

    constructor(value: ExpressionId, lent: boolean, first: uint32, count: uint32, leaves: boolean) {
        design();
    }
}

export class View implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly payload: boolean;
    readonly rights: Rights;

    constructor(base: ExpressionId, payload: boolean, rights: Rights) {
        design();
    }
}

export class Present implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly payload: boolean;
    readonly access: Rights;
    readonly temporary: boolean;

    constructor(source: ExpressionId, payload: boolean, access: Rights, temporary: boolean) {
        design();
    }
}

export class ConditionTest implements ImplicitlyCopyable {
    readonly predicate: TypeId;
    readonly first: uint32;
    readonly count: uint32;

    constructor(predicate: TypeId, first: uint32, count: uint32) {
        design();
    }
}

export class Lesson implements ImplicitlyCopyable {
    readonly place: RegionId;
    readonly subject: SubjectId;

    constructor(place: RegionId, subject: SubjectId) {
        design();
    }
}

export class Question implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    readonly retain: boolean;
    readonly predicate: ConditionTest | null;

    constructor(pattern: TypeId, retain: boolean, predicate: ConditionTest | null) {
        design();
    }
}

export class Tested implements ImplicitlyCopyable {
    readonly subject: ExpressionId;
    readonly split: Partition;
    readonly known: boolean | null;
    readonly question: Question;

    constructor(subject: ExpressionId, split: Partition, known: boolean | null, question: Question) {
        design();
    }
}

export class Transfer implements ImplicitlyCopyable {
    readonly operand: ExpressionId;
    readonly moving: boolean;

    constructor(operand: ExpressionId, moving: boolean) {
        design();
    }
}

export class ArrowValue implements ImplicitlyCopyable {
    readonly arrow: NodeId;
    readonly body: uint32;
    readonly first: uint32;
    readonly count: uint32;
    readonly moving: boolean;

    constructor(arrow: NodeId, body: uint32, first: uint32, count: uint32, moving: boolean) {
        design();
    }
}

export class CapturedPlace implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly access: PassingMode;
    readonly region: RegionId;
    readonly use: NodeId;

    constructor(source: ExpressionId, access: PassingMode, region: RegionId, use: NodeId) {
        design();
    }
}

export class FunctionReference implements ImplicitlyCopyable {
    readonly target: Selected;

    constructor(target: Selected) {
        design();
    }
}

export class MadeBody implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId) {
        design();
    }
}

export type KnownBody = Selected | NodeId | MadeBody;

/** [lld] Typing selects one invocation mode. A once callee transfers its owner, a repeatable callee that changes captures requires exclusive access, and other calls read. */
export class ValueCall implements ImplicitlyCopyable {
    readonly callee: ExpressionId;
    readonly first: uint32;
    readonly count: uint32;
    readonly mode: PassingMode;
    readonly known: KnownBody | null;

    constructor(callee: ExpressionId, first: uint32, count: uint32, mode: PassingMode, known: KnownBody | null) {
        design();
    }
}

export class Undecided implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(test: ExpressionId, yes: ExpressionId, no: ExpressionId) {
        design();
    }
}

// [lld] Only a concrete claim names a supplying declaration. Null preserves
// [lld] a proved conversion from an abstract receiver until instance closure.
export class Shown implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly head: NodeId | null;

    constructor(source: ExpressionId, head: NodeId | null) {
        design();
    }
}

export class DefaultObject implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class DirectCall implements ImplicitlyCopyable {
    readonly target: Selected;
    readonly first: uint32;
    readonly count: uint32;
    readonly quotes: Quotes | null;

    readonly acknowledged: boolean;

    constructor(target: Selected, first: uint32, count: uint32, quotes: Quotes | null, acknowledged: boolean) {
        design();
    }
}

/** [lld] An explicit read of the base or checked entry into a Refinement.
 * Only entry has a refined result. An open read has a BaseProjection
 * result until substitution. A read of a plain scalar is an identity.
 */
export class SuccessfulGuard implements ImplicitlyCopyable {}

export class ScalarView implements ImplicitlyCopyable {
    /** [lld] The single expression evaluated at this conversion. */
    readonly operand: ExpressionId;
    /** [lld] The known calculation, the success edge inside the generated function, or null for an ordinary read or dynamic call. */
    readonly required: TypeId | SuccessfulGuard | null;

    constructor(operand: ExpressionId, required: TypeId | SuccessfulGuard | null) {
        design();
    }

    /** [lld] Demand and lowering call the checked body only for a dynamic construction.
     * A known result, a successful guard and a read of the base require no call.
     */
    requiresCheck(result: Kind): boolean {
        design();
    }
}

export class Conversion implements ImplicitlyCopyable {
    readonly operation: NumericConversion;
    readonly operand: ExpressionId;
    readonly fails: boolean;

    constructor(operation: NumericConversion, operand: ExpressionId, fails: boolean) {
        design();
    }
}

export class OpenCalculation implements ImplicitlyCopyable {
    readonly operation: OpenOperation;
    readonly left: ExpressionId;
    readonly right: ExpressionId | null;
    readonly fails: boolean;

    constructor(operation: OpenOperation, left: ExpressionId, right: ExpressionId | null, fails: boolean) {
        design();
    }
}

export class UnaryCalculation implements ImplicitlyCopyable {
    readonly operation: NumericOperation;
    readonly operand: ExpressionId;

    constructor(operation: NumericOperation, operand: ExpressionId) {
        design();
    }
}

export class Calculation implements ImplicitlyCopyable {
    readonly operation: NumericOperation;
    readonly left: ExpressionId;
    readonly right: ExpressionId;
    readonly fails: boolean;

    constructor(operation: NumericOperation, left: ExpressionId, right: ExpressionId, fails: boolean) {
        design();
    }
}

export class Comparison implements ImplicitlyCopyable {
    readonly relation: Relation;
    readonly subject: CompareSubject;
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(relation: Relation, subject: CompareSubject, left: ExpressionId, right: ExpressionId) {
        design();
    }
}

export class Joining implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}

export class Negation implements ImplicitlyCopyable {
    readonly operand: ExpressionId;

    constructor(operand: ExpressionId) {
        design();
    }
}

export class ShortCircuit implements ImplicitlyCopyable {
    readonly decisive: boolean;
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(decisive: boolean, left: ExpressionId, right: ExpressionId) {
        design();
    }
}

export class Choice implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(test: ExpressionId, yes: ExpressionId, no: ExpressionId) {
        design();
    }
}

export class Arrival implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly view: TypeId | null;

    constructor(type: TypeId, view: TypeId | null) {
        design();
    }
}

export class ResourceCall implements ImplicitlyCopyable {
    readonly operation: BuiltIn;
    readonly type: TypeId;
    readonly first: uint32;
    readonly count: uint32;
    readonly input: Arrival | null;
    orders: OrderChoice | null;

    constructor(operation: BuiltIn, type: TypeId, first: uint32, count: uint32, input: Arrival | null) {
        design();
    }
}

export class Awaiting implements ImplicitlyCopyable {
    readonly task: ExpressionId;

    constructor(task: ExpressionId) {
        design();
    }
}

export class ErrorValue implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly native: boolean;

    constructor(source: ExpressionId, native: boolean) {
        design();
    }
}

export class Faulty implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type Meaning =
    | Scalar
    | OpenNumber
    | string
    | IdentityRead
    | StaticRead
    | Required
    | ModuleRead
    | QuotedRead
    | Read
    | Building
    | Projection
    | DefaultObject
    | Transfer
    | Element
    | ArrayValue
    | ListValue
    | ListSource
    | RecordValue
    | RecordSource
    | DirectCall
    | ArrowValue
    | FunctionReference
    | ValueCall
    | Conversion
    | ScalarView
    | UnaryCalculation
    | Calculation
    | OpenCalculation
    | Comparison
    | Joining
    | Negation
    | ShortCircuit
    | Choice
    | Tested
    | Present
    | View
    | ResourceCall
    | Awaiting
    | ErrorValue
    | Shown
    | Undecided
    | Faulty;

export class TypedExpression implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly type: TypeId;
    readonly meaning: Meaning;

    constructor(node: NodeId, type: TypeId, meaning: owned<Meaning>) {
        design();
    }
}
