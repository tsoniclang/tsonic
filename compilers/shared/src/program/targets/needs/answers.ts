import { Arguments, variables, argument, sameSubject } from "./substitution.js";
import { IdList } from "../../../base/identity/list.js";
import { type ExternalId, type InstanceId } from "../../../core/storage/key.js";
import type { PrimitiveWitness } from "../../../types/domains/operators.js";
import type { Program } from "../../rows/program.js";
import { Arena } from "../../../base/identity/arena.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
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
import { type List, appendRow, createList, rowAt, rowCount } from "../../../platform/list.js";
import {
    type TypeId,
    type TypeRow,
    children,
    singleChild,
    Variable,
    ClassType,
    InterfaceType,
    RecordType,
    UnionType,
    LibraryType,
    Application,
    Signature,
} from "../../../types/rows/type-rows.js";
import {
    type Answer,
    type Site,
    Copy,
    End,
    Need,
    type NeedId,
    Remapped,
    type RequirementId,
    type Rules,
    type Subject,
} from "./need.js";
import { type Range } from "./range.js";

export class Part implements ImplicitlyCopyable {
    readonly fact: NeedId | End | Copy;
    readonly at: uint32 | null;
    readonly onClass: boolean;
    constructor(fact: NeedId | End | Copy, at: uint32 | null, onClass: boolean) {
        this.fact = fact;
        this.at = at;
        this.onClass = onClass;
    }
}

export class Supply {
    readonly form: uint32;
    readonly parts: List<Part>;
    constructor(form: uint32, parts: owned<List<Part>>) {
        this.form = form;
        this.parts = move(parts);
    }
}

export interface Language {
    rules(): borrow<Rules, this>;
    answer(need: Need, range: Range): Answer;
    onClass(need: Need): boolean;
    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply;
}

// Each edge records an argument in order. Distinguish the two id spaces
// before indexing a position. A prefix may itself be a complete substitution.
export class Terms {
    private rows: Arena<Remapped>;
    private paths: PairIndex;
    private ends: PairIndex;
    private images: PairIndex;

    constructor() {
        this.rows = new Arena<Remapped>();
        this.paths = new PairIndex();
        this.ends = new PairIndex();
        this.images = new PairIndex();
    }

    private step(this: mut<Terms>, path: uint32, value: uint32): uint32 {
        const next = this.paths.count() + 1;
        return this.paths.insert(path, value, next) ?? next;
    }

    intern(this: mut<Terms>, term: TypeId, arguments_: owned<List<Subject>>): Id<Remapped> {
        let path: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(arguments_); i += 1) {
            const argument = rowAt(arguments_, i);
            if (is<Id<TypeRow>>(argument)) {
                path = this.step(path, 0);
                path = this.step(path, argument.position);
            } else {
                this.rows.at(argument);
                path = this.step(path, 1);
                path = this.step(path, argument.position);
            }
        }
        const prior = this.ends.insert(term.position, path, this.rows.count());
        if (prior !== null) {
            return new Id<Remapped>(prior);
        }
        return this.rows.add(new Remapped(term, move(arguments_)));
    }

    witness(this: mut<Terms>, subject: Id<Remapped>, actual: TypeId): void {
        this.rows.at(subject);
        const prior = this.images.insert(subject.position, 0, actual.position);
        if (prior !== null && prior !== actual.position) {
            throw new Error("Two closed images for the same substitution");
        }
    }

    private resolved(subject: Subject): Subject {
        if (is<Id<TypeRow>>(subject)) {
            return subject;
        }
        const found = this.images.lookup(subject.position, 0);
        return found === null ? subject : new Id<TypeRow>(found);
    }

    prepare(this: mut<Terms>, program: Program): void {
        // New rows are proper subterms. Their arguments have already been
        // composed, so every new row is smaller than the one that added it.
        for (let i: uint32 = 0; i < this.rows.count(); i += 1) {
            const id = new Id<Remapped>(i);
            const map = this.mapping(program, id);
            const term = this.at(id).term;
            const shape = program.types.at(term).shape;
            const child = singleChild(shape);
            if (child !== null) {
                this.substitute(program, child, map);
            }
            const parts = children(shape);
            if (parts !== null) {
                for (let j: uint32 = 0; j < parts.count; j += 1) {
                    this.substitute(program, program.types.argument(parts, j), map);
                }
            }
        }
    }

    find(program: Program, term: TypeId, map: Id<Remapped>): Subject {
        const bindings = this.mapping(program, map);
        if (!program.types.open(term)) {
            return term;
        }
        if (is<Variable>(program.types.at(term).shape)) {
            return this.resolved(bindings.at(term));
        }
        const parameters = variables(program, term);
        let identity = true;
        let path: uint32 | null = 0;
        for (let i: uint32 = 0; i < parameters.count(); i += 1) {
            const formal = parameters.at(i);
            const part = this.resolved(bindings.at(formal));
            identity = identity && sameSubject(part, formal);
            if (path !== null) {
                const direct = is<Id<TypeRow>>(part);
                const prefix = this.paths.lookup(path, direct ? 0 : 1);
                const at = is<Id<TypeRow>>(part) ? part.position : part.position;
                path = prefix === null ? null : this.paths.lookup(prefix, at);
            }
        }
        if (identity) {
            return term;
        }
        const found = path === null ? null : this.ends.lookup(term.position, path);
        if (found === null) {
            throw new Error("Part missing from the sealed remapping table");
        }
        return this.resolved(new Id<Remapped>(found));
    }

    term(subject: Subject): TypeId {
        return is<Id<TypeRow>>(subject) ? subject : this.at(subject).term;
    }

    mapping(program: Program, subject: Subject): Arguments {
        let result = new Arguments();
        if (!is<Id<TypeRow>>(subject)) {
            const mapped = this.at(subject);
            const formals = variables(program, mapped.term);
            if (formals.count() !== rowCount(mapped.arguments)) {
                throw new Error("Substitution arity disagrees with its term");
            }
            for (let i: uint32 = 0; i < formals.count(); i += 1) {
                result.bind(formals.at(i), rowAt(mapped.arguments, i));
            }
        }
        return move(result);
    }

    part(this: mut<Terms>, program: Program, subject: Subject, at: uint32): Subject {
        const child = argument(program, this.term(subject), at);
        if (is<Id<TypeRow>>(subject)) {
            return child;
        }
        const map = this.mapping(program, subject);
        return this.substitute(program, child, map);
    }

    substitute(this: mut<Terms>, program: Program, subject: Subject, bindings: Arguments): Subject {
        const type = this.term(subject);
        if (!program.types.open(type)) {
            return type;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            return this.resolved(bindings.at(type));
        }
        const formals = variables(program, type);
        let values = createList<Subject>();
        let identity = true;
        for (let i: uint32 = 0; i < formals.count(); i += 1) {
            const formal = formals.at(i);
            let value: Subject = this.resolved(bindings.at(formal));
            if (!is<Id<TypeRow>>(subject)) {
                const old: Subject = rowAt(this.at(subject).arguments, i);
                value = this.substitute(program, old, bindings);
            }
            identity = identity && sameSubject(formal, value);
            appendRow<Subject>(values, value);
        }
        if (identity) {
            return type;
        }
        const mapped = this.intern(type, move(values));
        const prior = this.resolved(mapped);
        if (is<Id<TypeRow>>(prior)) {
            return prior;
        }
        const actual = this.existing(program, type, mapped);
        if (actual === null) {
            return mapped;
        }
        this.witness(mapped, actual);
        return actual;
    }

    // A second spelling of an existing application must not create a second
    // requirement. Use the type table's own keys, never equality of samples.
    private existing(this: mut<Terms>, program: Program, type: TypeId, mapped: Id<Remapped>): TypeId | null {
        const shape = program.types.at(type).shape;
        if (!is<Application | ClassType | InterfaceType | LibraryType | RecordType | UnionType | Signature>(shape)) {
            return null;
        }
        const inputs = children(shape);
        if (inputs === null) {
            return null;
        }
        const map = this.mapping(program, mapped);
        let head: TypeId | null = null;
        const one = singleChild(shape);
        if (one !== null) {
            const result = this.substitute(program, one, map);
            if (!is<Id<TypeRow>>(result)) {
                return null;
            }
            head = result;
        }
        let items = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < inputs.count; i += 1) {
            const item = this.substitute(program, program.types.argument(inputs, i), map);
            if (!is<Id<TypeRow>>(item)) {
                return null;
            }
            items.append(item);
        }
        return program.types.existing(type, head, items);
    }

    at(id: Id<Remapped>): borrow<Remapped, this> {
        return this.rows.at(id);
    }
}

export class FromCaller implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        this.requirement = requirement;
    }
}
export class FromTerm implements ImplicitlyCopyable {
    readonly contract: Subject | null;
    readonly term: TypeId;
    constructor(term: TypeId, contract: Subject | null) {
        this.contract = contract;
        this.term = term;
    }
}
export class Built {
    readonly contract: Subject | null;
    readonly subject: Subject;
    readonly form: uint32;
    readonly parts: List<Supplier>;
    constructor(subject: Subject, contract: Subject | null, form: uint32, parts: owned<List<Supplier>>) {
        this.contract = contract;
        this.subject = subject;
        this.form = form;
        this.parts = move(parts);
    }
}
export class Supplied {
    primitive: PrimitiveWitness | null;
    readonly contract: Subject | null;
    readonly term: TypeId;
    readonly need: NeedId;
    form: uint32 | null;
    readonly excluded: Site | null;
    answer: InstanceId | ExternalId | null;
    cloneBody: InstanceId | null;
    readonly test: TestAnswer | null;
    constructor(
        term: TypeId,
        need: NeedId,
        contract: Subject | null,
        form: uint32 | null,
        excluded: Site | null,
        answer: InstanceId | ExternalId | null,
        primitive: PrimitiveWitness | null,
        test: owned<TestAnswer | null>,
    ) {
        this.contract = contract;
        this.term = term;
        this.need = need;
        this.test = move(test);
        this.excluded = excluded;
        this.answer = answer;
        this.primitive = primitive;
        this.cloneBody = null;
        if (answer !== null && primitive !== null) {
            throw new Error("A method and a primitive cannot supply one use");
        }
        this.form = form;
    }
}

export class Unreachable implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly site: Site;
    readonly subject: Subject;
    readonly contract: Subject | null;
    constructor(need: NeedId, site: Site, subject: Subject, contract: Subject | null) {
        this.need = need;
        this.site = site;
        this.subject = subject;
        this.contract = contract;
    }
}

export class TestAnswer {
    readonly constant: boolean | null;
    readonly yes: IdList<TypeRow>;
    constructor(constant: boolean | null, yes: owned<IdList<TypeRow>>) {
        this.constant = constant;
        this.yes = move(yes);
    }
}

export type Supplier = FromCaller | FromTerm | Built | Unreachable;
