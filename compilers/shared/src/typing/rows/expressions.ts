import { type Kind, kindRefined } from "../../types/domains/domains.js";
import type { SubjectId } from "../../types/formation/bounds.js";
import type { OrderChoice } from "../../types/builtins/orders.js";
import type { Id } from "../../base/identity/id.js";
import type { RegionId } from "../../flow/regions.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, move, type owned, type uint32 } from "../../platform/core.js";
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

// Read access lasts for the program. A known scalar also supplies a fact to subsequent checking.
export class ModuleRead implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly site: NodeId;
    readonly value: Scalar | string | null;

    constructor(position: uint32, site: NodeId, value: Scalar | string | null) {
        this.position = position;
        this.site = site;
        this.value = value;
    }
}

// The `ast` parameter at this position among those of the function.
export class QuotedRead implements ImplicitlyCopyable {
    readonly source: QuoteRef;
    readonly declaration: NodeId;

    constructor(source: QuoteRef, declaration: NodeId) {
        this.source = source;
        this.declaration = declaration;
    }
}

// The operand is checked in place and runs only as a private request.
export class Required implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly operand: ExpressionId;
    // `code<F>(…)`. The operand gives the text, and the expression is the function that is made from it.
    readonly made: boolean;

    constructor(first: uint32, operand: ExpressionId, made: boolean) {
        this.first = first;
        this.operand = operand;
        this.made = made;
    }
}

export class IdentityRead implements ImplicitlyCopyable {
    readonly subject: TypeId;
    constructor(subject: TypeId) {
        this.subject = subject;
    }
}

export class StaticRead implements ImplicitlyCopyable {
    readonly term: TypeId;
    // The type parameter.
    readonly site: NodeId;

    constructor(term: TypeId, site: NodeId) {
        this.term = term;
        this.site = site;
    }
}

export class Read implements ImplicitlyCopyable {
    readonly local: LocalId;

    constructor(local: LocalId) {
        this.local = local;
    }
}

// The object being initialized lives in the result slot, outside the list of inputs.
export class Building implements ImplicitlyCopyable {}

// A shared field has no position of its own.
export class Projection implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly field: DeclarationId | null;
    readonly position: uint32;
    readonly name: uint32;
    readonly shared: SharedName | null;
    readonly rights: Rights;

    constructor(base: ExpressionId, at: FieldAt, shared: SharedName | null, rights: Rights) {
        this.shared = shared;
        this.base = base;
        this.field = at.declaration;
        this.position = at.position;
        this.name = at.name;
        this.rights = rights;
    }
}

// A view changes what is known at the use. Its base still identifies the storage.
export class Element implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly index: ExpressionId;
    readonly known: uint32 | null;
    // What the index is compared with: the extent of the array, or the count of a list, which is given by its type.
    readonly bound: TypeId | null;
    readonly rights: Rights;

    constructor(base: ExpressionId, index: ExpressionId, known: uint32 | null, bound: TypeId | null, rights: Rights) {
        this.base = base;
        this.index = index;
        this.known = known;
        this.bound = bound;
        this.rights = rights;
    }
}

export class ArrayValue implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly first: uint32;
    readonly count: uint32;
    readonly fill: boolean;

    constructor(element: TypeId, first: uint32, count: uint32, fill: boolean) {
        this.element = element;
        this.first = first;
        this.count = count;
        this.fill = fill;
    }
}

// A list with elements and the elements of other lists. Its parts are values or sources, in the order of the source.
export class ListValue implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly first: uint32;
    readonly count: uint32;

    constructor(element: TypeId, first: uint32, count: uint32) {
        this.element = element;
        this.first = first;
        this.count = count;
    }
}

// `...list`: a slice whose elements are copied, or an owned array or list whose elements go into the new one.
export class ListSource implements ImplicitlyCopyable {
    readonly list: ExpressionId;

    constructor(list: ExpressionId) {
        this.list = list;
    }
}

// The value of one field of a record literal, and the position and the type of the field. A `RecordSource` has no position.
export class RecordPart implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly place: uint32 | null;
    readonly type: TypeId;

    readonly access: PassingMode;

    constructor(value: ExpressionId, place: uint32 | null, type: TypeId, access: PassingMode) {
        this.access = access;
        this.value = value;
        this.place = place;
        this.type = type;
    }
}

// A record literal. Its parts are in the order of the source.
export class RecordValue implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}

// `...person` in a record literal. The fields are those of its type, in their order.
export class RecordSource implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    // The fields of a place are copied, and a new value is taken apart.
    readonly lent: boolean;
    readonly first: uint32;
    readonly count: uint32;
    // Whether the release of a field that the literal does not take can fail.
    readonly leaves: boolean;

    constructor(value: ExpressionId, lent: boolean, first: uint32, count: uint32, leaves: boolean) {
        this.value = value;
        this.lent = lent;
        this.first = first;
        this.count = count;
        this.leaves = leaves;
    }
}

export class View implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly payload: boolean;
    readonly rights: Rights;

    constructor(base: ExpressionId, payload: boolean, rights: Rights) {
        this.base = base;
        this.payload = payload;
        this.rights = rights;
    }
}

// The present arm uses the same evaluation of the left operand as the test.
export class Present implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly payload: boolean;
    readonly access: Rights;
    readonly temporary: boolean;

    constructor(source: ExpressionId, payload: boolean, access: Rights, temporary: boolean) {
        this.source = source;
        this.payload = payload;
        this.access = access;
        this.temporary = temporary;
    }
}

export class ConditionTest implements ImplicitlyCopyable {
    readonly predicate: TypeId;
    readonly first: uint32;
    readonly count: uint32;

    constructor(predicate: TypeId, first: uint32, count: uint32) {
        this.predicate = predicate;
        this.first = first;
        this.count = count;
    }
}

export class Lesson implements ImplicitlyCopyable {
    readonly place: RegionId;
    readonly subject: SubjectId;

    constructor(place: RegionId, subject: SubjectId) {
        this.place = place;
        this.subject = subject;
    }
}

export class Question implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    readonly retain: boolean;
    readonly predicate: ConditionTest | null;

    constructor(pattern: TypeId, retain: boolean, predicate: ConditionTest | null) {
        this.pattern = pattern;
        this.retain = retain;
        this.predicate = predicate;
    }
}

export class Tested implements ImplicitlyCopyable {
    readonly subject: ExpressionId;
    readonly split: Partition;
    readonly known: boolean | null;
    readonly question: Question;

    constructor(subject: ExpressionId, split: Partition, known: boolean | null, question: Question) {
        this.question = question;
        this.subject = subject;
        this.split = split;
        this.known = known;
    }
}

export class Transfer implements ImplicitlyCopyable {
    readonly operand: ExpressionId;
    readonly moving: boolean;

    constructor(operand: ExpressionId, moving: boolean) {
        this.operand = operand;
        this.moving = moving;
    }
}

// `arrow` is the node of the arrow, also if the expression is `move(…)` around it.
export class ArrowValue implements ImplicitlyCopyable {
    readonly arrow: NodeId;
    readonly body: uint32;
    readonly first: uint32;
    readonly count: uint32;
    readonly moving: boolean;

    constructor(arrow: NodeId, body: uint32, first: uint32, count: uint32, moving: boolean) {
        this.arrow = arrow;
        this.body = body;
        this.first = first;
        this.count = count;
        this.moving = moving;
    }
}

// `source` belongs to the outer body, `region` to the body of the arrow.
export class CapturedPlace implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly access: PassingMode;
    readonly region: RegionId;
    // The use in the arrow that needs this access.
    readonly use: NodeId;

    constructor(source: ExpressionId, access: PassingMode, region: RegionId, use: NodeId) {
        this.source = source;
        this.access = access;
        this.region = region;
        this.use = use;
    }
}

export class FunctionReference implements ImplicitlyCopyable {
    readonly target: Selected;

    constructor(target: Selected) {
        this.target = target;
    }
}

// The function that `code` makes at this node.
export class MadeBody implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId) {
        this.node = node;
    }
}

// A declared function, or the node of an arrow.
export type KnownBody = Selected | NodeId | MadeBody;

// `exclusive` says that the call changes what the function captured.
export class ValueCall implements ImplicitlyCopyable {
    readonly callee: ExpressionId;
    readonly first: uint32;
    readonly count: uint32;
    readonly mode: PassingMode;
    readonly known: KnownBody | null;

    constructor(callee: ExpressionId, first: uint32, count: uint32, mode: PassingMode, known: KnownBody | null) {
        this.callee = callee;
        this.first = first;
        this.count = count;
        this.mode = mode;
        this.known = known;
    }
}

// A choice whose arms have no common type. The parameter that takes it decides, so its own type means nothing.
export class Undecided implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(test: ExpressionId, yes: ExpressionId, no: ExpressionId) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

// A value whose class or type parameter is hidden behind an interface, which is the type of the row. `head` proves it.
export class Shown implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly head: NodeId | null;

    constructor(source: ExpressionId, head: NodeId | null) {
        this.source = source;
        this.head = head;
    }
}

export class DefaultObject implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        this.type = type;
    }
}

export class DirectCall implements ImplicitlyCopyable {
    readonly target: Selected;
    readonly first: uint32;
    readonly count: uint32;
    // The arrows of the `ast` parameters, in the quotations of the rows. They are no arguments. Null without such a parameter.
    readonly quotes: Quotes | null;

    readonly acknowledged: boolean;

    constructor(target: Selected, first: uint32, count: uint32, quotes: Quotes | null, acknowledged: boolean) {
        this.acknowledged = acknowledged;
        this.target = target;
        this.first = first;
        this.count = count;
        this.quotes = quotes;
    }
}

export class SuccessfulGuard implements ImplicitlyCopyable {}

export class ScalarView implements ImplicitlyCopyable {
    readonly operand: ExpressionId;
    readonly required: TypeId | SuccessfulGuard | null;

    constructor(operand: ExpressionId, required: TypeId | SuccessfulGuard | null) {
        this.operand = operand;
        this.required = required;
    }

    requiresCheck(result: Kind): boolean {
        return this.required === null && result.same(kindRefined);
    }
}

export class Conversion implements ImplicitlyCopyable {
    readonly operation: NumericConversion;
    readonly operand: ExpressionId;
    readonly fails: boolean;

    constructor(operation: NumericConversion, operand: ExpressionId, fails: boolean) {
        this.operation = operation;
        this.operand = operand;
        this.fails = fails;
    }
}

// An operator, a comparison or a conversion on values of a type parameter whose bound is a union of numeric types. `right` is null
// for one operand.
export class OpenCalculation implements ImplicitlyCopyable {
    readonly operation: OpenOperation;
    readonly left: ExpressionId;
    readonly right: ExpressionId | null;
    readonly fails: boolean;

    constructor(operation: OpenOperation, left: ExpressionId, right: ExpressionId | null, fails: boolean) {
        this.operation = operation;
        this.left = left;
        this.right = right;
        this.fails = fails;
    }
}

export class UnaryCalculation implements ImplicitlyCopyable {
    readonly operation: NumericOperation;
    readonly operand: ExpressionId;

    constructor(operation: NumericOperation, operand: ExpressionId) {
        this.operation = operation;
        this.operand = operand;
    }
}

export class Calculation implements ImplicitlyCopyable {
    readonly operation: NumericOperation;
    readonly left: ExpressionId;
    readonly right: ExpressionId;
    readonly fails: boolean;

    constructor(operation: NumericOperation, left: ExpressionId, right: ExpressionId, fails: boolean) {
        this.operation = operation;
        this.left = left;
        this.right = right;
        this.fails = fails;
    }
}

export class Comparison implements ImplicitlyCopyable {
    readonly relation: Relation;
    readonly subject: CompareSubject;
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(relation: Relation, subject: CompareSubject, left: ExpressionId, right: ExpressionId) {
        this.relation = relation;
        this.subject = subject;
        this.left = left;
        this.right = right;
    }
}

// One text from all parts, in their order.
export class Joining implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}

export class Negation implements ImplicitlyCopyable {
    readonly operand: ExpressionId;

    constructor(operand: ExpressionId) {
        this.operand = operand;
    }
}

// The left value either decides the result immediately or demands the right value.
export class ShortCircuit implements ImplicitlyCopyable {
    readonly decisive: boolean;
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(decisive: boolean, left: ExpressionId, right: ExpressionId) {
        this.decisive = decisive;
        this.left = left;
        this.right = right;
    }
}

export class Choice implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(test: ExpressionId, yes: ExpressionId, no: ExpressionId) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

// The type that the last written input has to get. `view` is what is known of the type of the value that it replaces, or null.
export class Arrival implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly view: TypeId | null;

    constructor(type: TypeId, view: TypeId | null) {
        this.type = type;
        this.view = view;
    }
}

// `type` is what the operation works on, for example `Item[]`. A receiver is the first input.
export class ResourceCall implements ImplicitlyCopyable {
    readonly operation: BuiltIn;
    readonly type: TypeId;
    readonly first: uint32;
    readonly count: uint32;
    readonly input: Arrival | null;
    orders: OrderChoice | null;

    constructor(operation: BuiltIn, type: TypeId, first: uint32, count: uint32, input: Arrival | null) {
        this.operation = operation;
        this.type = type;
        this.first = first;
        this.count = count;
        this.input = input;
        this.orders = null;
    }
}

export class Awaiting implements ImplicitlyCopyable {
    readonly task: ExpressionId;

    constructor(task: ExpressionId) {
        this.task = task;
    }
}

export class ErrorValue implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly native: boolean;

    constructor(source: ExpressionId, native: boolean) {
        this.source = source;
        this.native = native;
    }
}

export class Faulty implements ImplicitlyCopyable {
    constructor() {}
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
        this.node = node;
        this.type = type;
        this.meaning = move(meaning);
    }
}
