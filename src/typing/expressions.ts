import type { CoreDeclaration } from "../names/core.js";
import type { Id } from "../base/id.js";
import type { RegionId } from "../flow/regions.js";
import type { DeclarationId } from "../names/declaration.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { CompareSubject, NumericConversion, NumericOperation, Relation } from "../types/operators.js";
import { mutablePassing, ownedPassing, type Partition, type PassingMode, readPassing, type TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import type { LocalId } from "./locals.js";
import type { Selected } from "./targets.js";

export type ExpressionId = Id<TypedExpression>;

// Read access lasts for the program. A known scalar also supplies a fact to subsequent checking.
export class ModuleRead implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly site: NodeId;
    readonly value: Scalar | null;

    constructor(position: uint32, site: NodeId, value: Scalar | null) {
        this.position = position;
        this.site = site;
        this.value = value;
    }
}

// The operand is checked in place and runs only as a private request.
export class Required implements ImplicitlyCopyable {
    readonly operation: CoreDeclaration;
    readonly first: uint32;
    readonly operand: ExpressionId;

    constructor(operation: CoreDeclaration, first: uint32, operand: ExpressionId) {
        this.operation = operation;
        this.first = first;
        this.operand = operand;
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

    constructor(local: LocalId) { this.local = local; }
}

// The object being initialized lives in the result slot, outside the list of inputs.
export class Building implements ImplicitlyCopyable {}

export class Rights implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly content: PassingMode;
    readonly writable: boolean;
    readonly movable: boolean;

    constructor(site: NodeId, content: PassingMode, writable: boolean, movable: boolean) {
        this.site = site;
        this.content = content;
        this.writable = writable;
        this.movable = movable;
    }

    project(site: NodeId, content: PassingMode, frozen: boolean): Rights {
        const writable = this.writable && !frozen && !content.read();
        return new Rights(site, content, writable, writable && this.movable && content.owned());
    }
}

export class Projection implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly field: DeclarationId;
    readonly position: uint32;
    readonly rights: Rights;

    constructor(base: ExpressionId, field: DeclarationId, position: uint32, rights: Rights) {
        this.base = base;
        this.field = field;
        this.position = position;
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

export class IndexFrom implements ImplicitlyCopyable {
    readonly conversion: Conversion;
    readonly extent: TypeId;
    readonly finite: TypeId;

    constructor(conversion: Conversion, extent: TypeId, finite: TypeId) {
        this.conversion = conversion;
        this.extent = extent;
        this.finite = finite;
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

export class Tested implements ImplicitlyCopyable {
    readonly subject: ExpressionId;
    readonly split: Partition;
    readonly pattern: TypeId;
    readonly known: boolean | null;

    readonly retain: boolean;

    constructor(subject: ExpressionId, split: Partition, known: boolean | null, retain: boolean, pattern: TypeId) {
        this.pattern = pattern;
        this.retain = retain;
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

    constructor(target: Selected) { this.target = target; }
}

// A declared function, or the node of an arrow.
export type KnownBody = Selected | NodeId;

// `exclusive` says that the call changes what the function captured.
export class ValueCall implements ImplicitlyCopyable {
    readonly callee: ExpressionId;
    readonly first: uint32;
    readonly count: uint32;
    readonly exclusive: boolean;
    readonly known: KnownBody | null;

    constructor(callee: ExpressionId, first: uint32, count: uint32, exclusive: boolean, known: KnownBody | null) {
        this.callee = callee;
        this.first = first;
        this.count = count;
        this.exclusive = exclusive;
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
    readonly head: NodeId;

    constructor(source: ExpressionId, head: NodeId) {
        this.source = source;
        this.head = head;
    }
}

export class DefaultObject implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

export class DirectCall implements ImplicitlyCopyable {
    readonly target: Selected;
    readonly first: uint32;
    readonly count: uint32;

    constructor(target: Selected, first: uint32, count: uint32) {
        this.target = target;
        this.first = first;
        this.count = count;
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

export class UnaryCalculation implements ImplicitlyCopyable {
    readonly operation: NumericOperation;
    readonly operand: ExpressionId;
    readonly fails: boolean;

    constructor(operation: NumericOperation, operand: ExpressionId, fails: boolean) {
        this.operation = operation;
        this.operand = operand;
        this.fails = fails;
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

export class Negation implements ImplicitlyCopyable {
    readonly operand: ExpressionId;

    constructor(operand: ExpressionId) { this.operand = operand; }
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

// An operation of a library type.
class ResourceOperation implements ImplicitlyCopyable {
    readonly label: string;
    // How it takes the receiver, if it has one, and the value that is given last.
    readonly receiver: PassingMode;
    readonly given: PassingMode;

    constructor(label: string, receiver: PassingMode, given: PassingMode) {
        this.label = label;
        this.receiver = receiver;
        this.given = given;
    }

    same(other: ResourceOperation): boolean { return this.label === other.label; }
}

export type { ResourceOperation };

export const createShared = new ResourceOperation("create Shared", readPassing, ownedPassing);
export const createAtomic = new ResourceOperation("create Atomic", readPassing, ownedPassing);
export const createMutex = new ResourceOperation("create Mutex", readPassing, ownedPassing);
export const weakenShared = new ResourceOperation("weaken", readPassing, ownedPassing);
export const upgradeWeak = new ResourceOperation("upgrade", readPassing, ownedPassing);
export const readMessage = new ResourceOperation("error text", readPassing, ownedPassing);
export const loadAtomic = new ResourceOperation("load", readPassing, ownedPassing);
export const storeAtomic = new ResourceOperation("store", readPassing, ownedPassing);
export const lockMutex = new ResourceOperation("lock", readPassing, ownedPassing);
export const countList = new ResourceOperation("count", readPassing, ownedPassing);
export const addToList = new ResourceOperation("add", mutablePassing, ownedPassing);
export const popFromList = new ResourceOperation("pop", mutablePassing, ownedPassing);
export const removeFromList = new ResourceOperation("remove", mutablePassing, ownedPassing);
export const clearList = new ResourceOperation("clear", mutablePassing, ownedPassing);
export const reserveList = new ResourceOperation("reserve", mutablePassing, ownedPassing);
export const resizeList = new ResourceOperation("resize", mutablePassing, readPassing);

// `type` is the resource, for example `Shared<Item>`. A receiver is the first input. `input` is the type of a given value.
export class ResourceCall implements ImplicitlyCopyable {
    readonly operation: ResourceOperation;
    readonly type: TypeId;
    readonly first: uint32;
    readonly count: uint32;
    readonly input: TypeId | null;

    constructor(operation: ResourceOperation, type: TypeId, first: uint32, count: uint32, input: TypeId | null) {
        this.operation = operation;
        this.type = type;
        this.first = first;
        this.count = count;
        this.input = input;
    }
}

// The value inside of a `Shared` or of what a guard protects.
export class Payload implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly rights: Rights;

    constructor(base: ExpressionId, rights: Rights) {
        this.base = base;
        this.rights = rights;
    }
}

export class Awaiting implements ImplicitlyCopyable {
    readonly task: ExpressionId;

    constructor(task: ExpressionId) { this.task = task; }
}

export class ErrorValue implements ImplicitlyCopyable {
    readonly text: ExpressionId;

    constructor(text: ExpressionId) { this.text = text; }
}

export class Faulty implements ImplicitlyCopyable {
    constructor() {}
}

export type Meaning = Scalar | string | StaticRead | Required | ModuleRead | Read | Building | Projection | DefaultObject | Transfer
    | Element | ArrayValue | IndexFrom | DirectCall | ArrowValue | FunctionReference | ValueCall | Conversion | UnaryCalculation | Calculation
    | Comparison | Negation | ShortCircuit | Choice | Tested | Present | View | Payload | ResourceCall | Awaiting | ErrorValue | Shown | Undecided | Faulty;

export class TypedExpression implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly type: TypeId;
    readonly meaning: Meaning;

    constructor(node: NodeId, type: TypeId, meaning: Meaning) {
        this.node = node;
        this.type = type;
        this.meaning = meaning;
    }
}
