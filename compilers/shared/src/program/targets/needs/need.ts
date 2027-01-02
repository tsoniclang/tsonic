import { Arena } from "../../../base/identity/arena.js";
import { Id } from "../../../base/identity/id.js";
import type { BindingRef, Point } from "../../../core/bodies/structure.js";
import type { Arithmetic, Compare, Convert, Unary } from "../../../core/operations/compute.js";
import type { InstanceKey, RequirementKey } from "../../../core/storage/key.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import {
    Error,
    type ImplicitlyCopyable,
    type borrow,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Target } from "../control/bodies.js";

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
    constructor(input: uint32 | null) {
        this.input = input;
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
}

export class Call {
    readonly target: Target;
    readonly open: InstanceKey | RequirementKey | null;
    constructor(target: owned<Target>, open: InstanceKey | RequirementKey | null) {
        this.target = move(target);
        this.open = open;
    }
}

export class Operate implements ImplicitlyCopyable {
    readonly operation: Arithmetic | Unary | Compare | Convert;
    readonly second: TypeId | null;
    constructor(operation: Arithmetic | Unary | Compare | Convert, second: TypeId | null) {
        this.operation = operation;
        this.second = second;
    }
}

export class Copy implements ImplicitlyCopyable {}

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
    constructor(point: Point) {
        this.point = point;
    }
}

export type Fact = Call | Operate | Copy | End | Lend | Constant | Shape | Choice;

export class Need {
    readonly own: DeclarationId;
    readonly fact: Fact;
    readonly subject: TypeId;
    readonly sites: List<Site>;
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

export class Separate implements ImplicitlyCopyable {
    readonly first: Id<Rule>;
    readonly second: Id<Rule>;
    constructor(first: Id<Rule>, second: Id<Rule>) {
        this.first = first;
        this.second = second;
    }
}

export type Answer = Native | Parameter | Separate;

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
    readonly answer: Answer;
    constructor(own: DeclarationId, place: DeclarationId, need: NeedId, subject: Subject, answer: Answer) {
        this.own = own;
        this.place = place;
        this.need = need;
        this.subject = subject;
        this.answer = answer;
    }
}
