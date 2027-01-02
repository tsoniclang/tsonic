import { Arena } from "../../../base/identity/arena.js";
import { Id } from "../../../base/identity/id.js";
import { BindingRef, Point, samePoint } from "../../../core/bodies/structure.js";
import type { InstanceKey, OverloadKey, RequirementKey } from "../../../core/storage/key.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import {
    Error,
    type ImplicitlyCopyable,
    type borrow,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import { type OpenForm, openSecond, sameOpenForm } from "../../../types/builtins/open-numbers.js";
import { BaseProjection, type TypeId } from "../../../types/rows/type-rows.js";
import type { Target } from "../control/bodies.js";
import type { Program } from "../../rows/program.js";

export function overloadSelector(program: Program, key: OverloadKey, input: uint32 | null): uint32 | null {
    const type =
        input === null ? program.types.resultType(key.signature) : program.types.parameterType(key.signature, input);
    for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
        if (type.same(program.types.argument(key.actuals, i))) {
            return i;
        }
    }
    return null;
}

export function baseSubject(program: Program, type: TypeId): TypeId | null {
    const shape = program.types.at(type).shape;
    return is<BaseProjection>(shape) ? shape.subject : null;
}

export function overloadSubject(program: Program, key: OverloadKey, signature: TypeId, selector: uint32): TypeId {
    for (let i: uint32 = 0; i < program.types.parameterCount(key.signature); i += 1) {
        const axis = overloadSelector(program, key, i);
        if (axis !== null && axis === selector) {
            const type = program.types.parameterType(signature, i);
            return baseSubject(program, type) ?? type;
        }
    }
    throw new Error("Missing input for a checked overload selector");
}

export type NeedId = Id<Need>;
export type RequirementId = Id<Requirement>;

export class FieldSite implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
}

export class HeadSite implements ImplicitlyCopyable {
    readonly input: uint32 | null;
    readonly member: DeclarationId | null;
    constructor(input: uint32 | null, member: DeclarationId | null) {
        this.input = input;
        this.member = member;
    }
}

export class ExitSite implements ImplicitlyCopyable {
    readonly entry: uint32;
    readonly step: uint32;
    constructor(entry: uint32, step: uint32) {
        this.entry = entry;
        this.step = step;
    }
}

export class Site implements ImplicitlyCopyable {
    readonly path: uint32;
    readonly at: Point | BindingRef | ExitSite | FieldSite | HeadSite;
    constructor(path: uint32, at: Point | BindingRef | ExitSite | FieldSite | HeadSite) {
        this.path = path;
        this.at = at;
    }

    same(other: Site): boolean {
        if (this.path !== other.path) {
            return false;
        }
        const left = this.at;
        const right = other.at;
        if (is<Point>(left)) {
            return is<Point>(right) && samePoint(left, right);
        }
        if (is<BindingRef>(left)) {
            return (
                is<BindingRef>(right) && left.owner.serial === right.owner.serial && left.position === right.position
            );
        }
        if (is<ExitSite>(left)) {
            return is<ExitSite>(right) && left.entry === right.entry && left.step === right.step;
        }
        if (is<HeadSite>(left)) {
            if (!is<HeadSite>(right)) {
                return false;
            }
            const first = left.member;
            const second = right.member;
            if (first === null ? second !== null : second === null || !first.same(second)) {
                return false;
            }
            const a = left.input;
            const b = right.input;
            return a === null ? b === null : b !== null && a === b;
        }
        return is<FieldSite>(right) && left.position === right.position;
    }
}

export class Call {
    readonly target: Target;
    readonly open: InstanceKey | RequirementKey | OverloadKey | null;
    constructor(target: owned<Target>, open: InstanceKey | RequirementKey | OverloadKey | null) {
        this.target = move(target);
        this.open = open;
    }
}

export class Operate implements ImplicitlyCopyable {
    readonly operation: OpenForm;
    readonly second: TypeId | null;
    /** When only the destination varies it owns the need.
     * The second term then names the fixed input of the conversion. */
    readonly destinationFirst: boolean;
    constructor(operation: OpenForm, right: TypeId | null, fixedInput: TypeId | null) {
        this.operation = operation;
        this.destinationFirst = fixedInput !== null;
        this.second = fixedInput ?? openSecond(operation, right);
    }

    same(other: Operate): boolean {
        const a = this.second;
        const b = other.second;
        return (
            this.destinationFirst === other.destinationFirst &&
            (a === null ? b === null : b !== null && a.same(b)) &&
            sameOpenForm(this.operation, other.operation)
        );
    }
}

export class Copy implements ImplicitlyCopyable {
    readonly explicit: boolean;
    constructor(explicit: boolean) {
        this.explicit = explicit;
    }
}

export class End implements ImplicitlyCopyable {}

export class Lend implements ImplicitlyCopyable {
    readonly writes: boolean;
    constructor(writes: boolean) {
        this.writes = writes;
    }
}

export class Constant implements ImplicitlyCopyable {
    readonly identity: boolean;
    constructor(identity: boolean) {
        this.identity = identity;
    }
}

export class Shape implements ImplicitlyCopyable {}

export class Choice implements ImplicitlyCopyable {
    readonly point: Point;
    readonly test: uint32;
    readonly disposal: boolean;
    readonly absence: boolean;
    readonly pattern: TypeId | null;
    constructor(point: Point, test: uint32, disposal: boolean, absence: boolean, pattern: TypeId | null) {
        this.pattern = pattern;
        this.absence = absence;
        this.disposal = disposal;
        this.point = point;
        this.test = test;
    }
}

export type Fact = Call | Operate | Copy | End | Lend | Constant | Shape | Choice;

export class Need {
    readonly own: DeclarationId;
    readonly fact: Fact;
    readonly subject: TypeId;
    sites: List<Site>;
    constructor(own: DeclarationId, fact: owned<Fact>, subject: TypeId, sites: owned<List<Site>>) {
        this.own = own;
        this.fact = move(fact);
        this.subject = subject;
        this.sites = move(sites);
    }
}

export class Rule {
    readonly heading: string;
    constructor(heading: string) {
        this.heading = heading;
    }
}

export class Rules {
    private rows: Arena<Rule>;

    constructor() {
        this.rows = new Arena<Rule>();
    }

    add(this: mut<Rules>, heading: string): Id<Rule> {
        if (heading === "") {
            throw new Error("A rule needs a design heading");
        }
        for (let i: uint32 = 0; i < this.rows.count(); i += 1) {
            if (this.rows.at(new Id<Rule>(i)).heading === heading) {
                throw new Error("Duplicate generic rule heading");
            }
        }
        return this.rows.add(new Rule(heading));
    }

    at(id: Id<Rule>): borrow<Rule, this> {
        return this.rows.at(id);
    }
}

export class Native implements ImplicitlyCopyable {}

export class Parameter implements ImplicitlyCopyable {
    readonly rule: Id<Rule>;
    constructor(rule: Id<Rule>) {
        this.rule = rule;
    }
}

export type Answer = Native | Parameter;

export class Remapped {
    readonly term: TypeId;
    readonly arguments: List<Subject>;
    constructor(term: TypeId, arguments_: owned<List<Subject>>) {
        this.term = term;
        this.arguments = move(arguments_);
    }
}

export type Subject = TypeId | Id<Remapped>;

export class Requirement {
    readonly own: DeclarationId;
    readonly place: DeclarationId;
    readonly need: NeedId;
    readonly subject: Subject;
    readonly contract: Subject | null;
    readonly answer: Answer;
    fieldOnly: boolean;
    constructor(
        own: DeclarationId,
        place: DeclarationId,
        need: NeedId,
        subject: Subject,
        contract: Subject | null,
        answer: Answer,
        fieldOnly: boolean,
    ) {
        this.own = own;
        this.place = place;
        this.need = need;
        this.subject = subject;
        this.contract = contract;
        this.answer = answer;
        this.fieldOnly = fieldOnly;
    }
}
