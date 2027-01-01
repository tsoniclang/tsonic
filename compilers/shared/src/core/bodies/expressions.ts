import { move } from "../../platform/core.js";
import type { ImplicitlyCopyable, origins, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { CompareSubject, NumericConversion, NumericOperation, Relation } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ConstantId } from "../storage/constant.js";
import type { BodyId, DeliveryId, ExternalId, ModuleConstantId } from "../storage/key.js";
import type { BindingRef, Point } from "./structure.js";

export class Literal implements ImplicitlyCopyable {
    readonly constant: ConstantId;

    readonly install: Point | null;
    constructor(constant: ConstantId, install: Point | null) {
        this.install = install;
        this.constant = constant;
    }
}

export class Read implements ImplicitlyCopyable {
    readonly root: BindingRef | ModuleConstantId;

    readonly acquire: Point | null;

    constructor(root: BindingRef | ModuleConstantId, acquire: Point | null) {
        this.root = root;
        this.acquire = acquire;
    }
}

export class Field implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class Member implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly field: uint32 | null;

    constructor(type: TypeId, field: uint32 | null) {
        this.type = type;
        this.field = field;
    }
}

export class SharedField {
    readonly name: string;
    readonly type: TypeId;
    readonly members: List<Member>;

    constructor(name: owned<string>, type: TypeId, members: owned<List<Member>>) {
        this.name = name;
        this.type = type;
        this.members = move(members);
    }
}

export class ArmValue implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        this.type = type;
    }
}

export class Element<U> {
    readonly selector: origins<U, selector>;
    readonly bounds: Point;

    constructor(selector: owned<U>, bounds: Point) {
        this.selector = move(selector);
        this.bounds = bounds;
    }
}

export class ThroughLoan implements ImplicitlyCopyable {}

export class Projection<U> {
    readonly base: origins<U, base>;
    readonly part: origins<Field | SharedField | ArmValue | Element<U> | ThroughLoan, part>;

    readonly acquire: Point | null;

    constructor(
        base: owned<U>,
        part: owned<Field | SharedField | ArmValue | Element<U> | ThroughLoan>,
        acquire: Point | null,
    ) {
        this.acquire = acquire;
        this.base = move(base);
        this.part = move(part);
    }
}

export class TypeTest<U> {
    readonly value: origins<U, value>;
    readonly types: List<TypeId>;

    constructor(value: owned<U>, types: owned<List<TypeId>>) {
        this.value = move(value);
        this.types = move(types);
    }
}

export class Cast<U> {
    readonly value: origins<U, value>;
    readonly numeric: NumericConversion | null;
    readonly delivery: DeliveryId | null;

    constructor(value: owned<U>, numeric: NumericConversion | null, delivery: DeliveryId | null) {
        this.value = move(value);
        this.numeric = numeric;
        this.delivery = delivery;
    }
}

export class Scalar<U> {
    readonly left: origins<U, left>;
    readonly operation: NumericOperation;
    readonly right: origins<U | null, right>;

    readonly compute: Point;
    constructor(left: owned<U>, operation: NumericOperation, right: owned<U | null>, compute: Point) {
        this.compute = compute;
        this.left = move(left);
        this.operation = operation;
        this.right = move(right);
    }
}

export class Negate<U> {
    readonly value: origins<U, value>;

    constructor(value: owned<U>) {
        this.value = move(value);
    }
}

export class Compare<U> {
    readonly left: origins<U, left>;
    readonly relation: Relation;
    readonly subject: CompareSubject;
    readonly right: origins<U, right>;

    constructor(left: owned<U>, relation: Relation, subject: CompareSubject, right: owned<U>) {
        this.left = move(left);
        this.relation = relation;
        this.subject = subject;
        this.right = move(right);
    }
}

export class Prefix<U> {
    readonly effects: origins<List<U>, effects>;
    readonly result: origins<U, result>;

    constructor(effects: owned<List<U>>, result: owned<U>) {
        this.effects = move(effects);
        this.result = move(result);
    }
}

export class ArmInstalls implements ImplicitlyCopyable {
    readonly yes: Point | null;
    readonly no: Point | null;

    constructor(yes: Point | null, no: Point | null) {
        this.yes = yes;
        this.no = no;
    }
}

export class Conditional<U> {
    readonly test: origins<U, test>;
    readonly yes: origins<U, yes>;
    readonly no: origins<U, no>;
    readonly installs: ArmInstalls;

    constructor(test: owned<U>, yes: owned<U>, no: owned<U>, installs: ArmInstalls) {
        this.installs = installs;
        this.test = move(test);
        this.yes = move(yes);
        this.no = move(no);
    }
}

export class ShortCircuit<U> {
    readonly left: origins<U, left>;
    readonly decisive: boolean;
    readonly right: origins<U, right>;
    readonly installs: ArmInstalls;

    constructor(left: owned<U>, decisive: boolean, right: owned<U>, installs: ArmInstalls) {
        this.installs = installs;
        this.left = move(left);
        this.decisive = decisive;
        this.right = move(right);
    }
}

export class Coalesce<U> {
    readonly left: origins<U, left>;
    readonly fallback: origins<U, fallback>;
    readonly acquire: Point | null;
    readonly installs: ArmInstalls;

    constructor(left: owned<U>, fallback: owned<U>, acquire: Point | null, installs: ArmInstalls) {
        this.installs = installs;
        this.acquire = acquire;
        this.left = move(left);
        this.fallback = move(fallback);
    }
}

export class Initializer<U> {
    readonly position: uint32;
    readonly value: origins<U, value>;
    readonly install: Point;

    constructor(position: uint32, value: owned<U>, install: Point) {
        this.position = position;
        this.value = move(value);
        this.install = install;
    }
}

export class AppendRange<U> {
    readonly source: origins<U, source>;
    readonly remaining: uint32;
    readonly install: Point;

    readonly whole: boolean;

    constructor(source: owned<U>, remaining: uint32, install: Point, whole: boolean) {
        this.whole = whole;
        this.source = move(source);
        this.remaining = remaining;
        this.install = install;
    }
}

export class FieldGroup<U> {
    readonly source: origins<U, source>;
    readonly binding: BindingRef;
    readonly fields: origins<List<Initializer<U>>, fields>;
    readonly parts: List<BindingRef>;

    constructor(
        source: owned<U>,
        binding: BindingRef,
        fields: owned<List<Initializer<U>>>,
        parts: owned<List<BindingRef>>,
    ) {
        this.source = move(source);
        this.binding = binding;
        this.fields = move(fields);
        this.parts = move(parts);
    }
}

export type ConstructionPart<U> = Initializer<U> | AppendRange<U> | FieldGroup<U>;

export class Construct<U> {
    readonly receiver: BindingRef;
    readonly parts: origins<List<ConstructionPart<U>>, parts>;
    readonly complete: Point;

    constructor(receiver: BindingRef, parts: owned<List<ConstructionPart<U>>>, complete: Point) {
        this.receiver = receiver;
        this.parts = move(parts);
        this.complete = complete;
    }
}

export class Fill implements ImplicitlyCopyable {}

export class Interpolate<U> {
    readonly parts: List<U>;

    constructor(parts: owned<List<U>>) {
        this.parts = move(parts);
    }
}

export class FunctionValue<U> {
    readonly functionId: BodyId | ExternalId;
    readonly captures: origins<List<U>, captures>;

    readonly complete: Point;
    constructor(functionId: BodyId | ExternalId, captures: owned<List<U>>, complete: Point) {
        this.complete = complete;
        this.functionId = functionId;
        this.captures = move(captures);
    }
}

export class CallPoints implements ImplicitlyCopyable {
    readonly handoff: Point;
    readonly invoke: Point;
    readonly bounds: Point | null;

    constructor(handoff: Point, invoke: Point, bounds: Point | null) {
        this.handoff = handoff;
        this.invoke = invoke;
        this.bounds = bounds;
    }
}

export class Call<U, C> {
    readonly target: origins<C, target>;
    readonly callee: origins<U | null, callee>;
    readonly receiver: origins<U | null, receiver>;
    readonly inputs: origins<List<U>, inputs>;
    readonly handoff: Point;
    readonly invoke: Point;
    readonly bounds: Point | null;

    constructor(
        target: owned<C>,
        callee: owned<U | null>,
        receiver: owned<U | null>,
        inputs: owned<List<U>>,
        points: CallPoints,
    ) {
        this.target = move(target);
        this.callee = move(callee);
        this.receiver = move(receiver);
        this.inputs = move(inputs);
        this.handoff = points.handoff;
        this.invoke = points.invoke;
        this.bounds = points.bounds;
    }
}

export class Start<U> {
    readonly task: origins<U, task>;
    readonly background: boolean;

    constructor(task: owned<U>, background: boolean) {
        this.task = move(task);
        this.background = background;
    }
}

export class Wait<U, W> {
    readonly task: origins<U, task>;
    readonly waiting: origins<W, waiting>;

    constructor(task: owned<U>, waiting: owned<W>) {
        this.task = move(task);
        this.waiting = move(waiting);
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
    | Prefix<U>
    | Conditional<U>
    | ShortCircuit<U>
    | Coalesce<U>
    | Construct<U>
    | Fill
    | Interpolate<U>
    | FunctionValue<U>
    | Call<U, C>
    | Start<U>
    | Wait<U, W>;
