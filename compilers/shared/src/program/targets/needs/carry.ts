import type { IdList } from "../../../base/identity/list.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { BodyId, ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import type { Groups } from "./groups.js";
import type { Needs } from "./sites.js";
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
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import {
    type Answer,
    type Requirement,
    type Site,
    type Copy,
    type End,
    type Need,
    type NeedId,
    Remapped,
    type RequirementId,
    type Rules,
    type Subject,
} from "./need.js";
import type { Range } from "./range.js";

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

    constructor() {
        this.rows = new Arena<Remapped>();
        this.paths = new PairIndex();
        this.ends = new PairIndex();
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
    readonly term: TypeId;
    constructor(term: TypeId) {
        this.term = term;
    }
}
export class Built {
    readonly form: uint32;
    readonly parts: List<Supplier>;
    constructor(form: uint32, parts: owned<List<Supplier>>) {
        this.form = form;
        this.parts = move(parts);
    }
}
export class Supplied implements ImplicitlyCopyable {
    readonly term: TypeId;
    readonly need: NeedId;
    readonly form: uint32 | null;
    readonly excluded: Site | null;
    readonly answer: InstanceId | ExternalId | null;
    constructor(
        term: TypeId,
        need: NeedId,
        form: uint32 | null,
        excluded: Site | null,
        answer: InstanceId | ExternalId | null,
    ) {
        this.term = term;
        this.need = need;
        this.excluded = excluded;
        this.answer = answer;
        this.form = form;
    }
}

export class Unreachable implements ImplicitlyCopyable {
    readonly site: Site;
    constructor(site: Site) {
        this.site = site;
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

export class Requirements {
    constructor(
        program: Program,
        selected: Selection,
        needs: Needs,
        links: owned<ExternalForms | null>,
        language: Language,
    ) {
        throw new Error("Unfinished carry checkpoint");
    }
    at(id: RequirementId): borrow<Requirement, this> {
        throw new Error("Unfinished carry checkpoint");
    }
    groups(): borrow<Groups, this> {
        throw new Error("Unfinished carry checkpoint");
    }
    terms(): borrow<Terms, this> {
        throw new Error("Unfinished carry checkpoint");
    }
    test(application: BodyId, need: NeedId, site: Site): TestAnswer | Unreachable {
        throw new Error("Unfinished carry checkpoint");
    }
    supplied(): borrow<List<Supplied>, this> {
        throw new Error("Unfinished carry checkpoint");
    }
    range(need: NeedId): borrow<Range, this> {
        throw new Error("Unfinished carry checkpoint");
    }
    answer(need: NeedId): Answer {
        throw new Error("Unfinished carry checkpoint");
    }
    of(own: DeclarationId): IdList<Requirement> {
        throw new Error("Unfinished carry checkpoint");
    }
    supply(written: BodyId | TypeId, need: NeedId, site: Site): borrow<List<Supplier>, this> {
        throw new Error("Unfinished carry checkpoint");
    }
    check(written: BodyId, need: NeedId, site: Site, application: InstanceId | null): SiteCheck | null {
        throw new Error("Unfinished carry checkpoint");
    }
}
