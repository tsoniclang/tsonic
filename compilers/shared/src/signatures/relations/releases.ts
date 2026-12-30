import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import {
    type Kind,
    kindUnsafeCell,
    kindApplication,
    kindArray,
    kindWord,
    kindNominal,
    kindSelf,
    kindRecord,
    kindUnion,
    kindVariable,
    grows,
    insideAt,
    fallibleEnd,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { plainStorage } from "../../names/declarations/standard.js";
import { assumes, implicitCopy, offersCopy } from "../../types/relations/relations.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { CallableHeader, FieldHeader } from "../types/publication.js";

// What is known about the release of a value of a type.
class Release implements ImplicitlyCopyable {
    readonly rank: uint32;

    constructor(rank: uint32) {
        this.rank = rank;
    }
    same(other: Release): boolean {
        return this.rank === other.rank;
    }
}

export type { Release };

export const releaseQuiet = new Release(0);
// As far as the cleanup methods of its classes can fail.
const releaseMethods = new Release(1);
// The type arguments decide. Verify asks again for each instance.
export const releaseOpen = new Release(2);
// It runs something that nobody knows, or a body that is suspended.
export const releaseFails = new Release(3);

// A type that a value owns. Its type parameters belong to the class at `owner`, or to the program if it is 0.
class Part implements ImplicitlyCopyable {
    readonly owner: uint32;
    readonly type: TypeId;

    constructor(owner: uint32, type: TypeId) {
        this.owner = owner;
        this.type = type;
    }
}

// One declaration of a class, with the type parameters of which it owns a value.
class Owner {
    readonly declaration: DeclarationId | null;
    seen: PairIndex;
    owned: PairIndex;
    users: List<Part>;

    constructor(declaration: DeclarationId | null) {
        this.declaration = declaration;
        this.seen = new PairIndex();
        this.owned = new PairIndex();
        this.users = createList<Part>();
    }
}

function undecided(kind: Kind): boolean {
    return kind.same(kindApplication) || kind.same(kindSelf);
}

// Goes through everything that a value owns. Each class is read once, whatever its type arguments are. A type that was asked
// before is not opened again. A field whose type names no type parameter belongs to the program, so this holds for it too.
class Search {
    private readonly answers: borrow<PairIndex, answers>;
    private known: PairIndex;
    private owners: List<Owner>;
    private pending: List<Part>;
    private methods: boolean;
    private open: boolean;
    steps: uint32;

    constructor(answers: PairIndex) {
        this.answers = answers;
        this.known = new PairIndex();
        this.owners = createList<Owner>();
        this.pending = createList<Part>();
        this.methods = false;
        this.open = false;
        this.steps = 0;
    }

    private add(this: mut<Search>, owner: uint32, type: TypeId): void {
        let row = editRow(this.owners, owner);
        if (row.seen.insert(type.position, 0, 0) === null) {
            appendRow(this.pending, new Part(owner, type));
        }
    }

    // False if the cleanup method is one of a library that can fail.
    private hook(this: mut<Search>, headers: Headers, declaration: DeclarationId): boolean {
        const hook = headers.dropHook(declaration);
        if (hook === null) {
            return true;
        }
        const header = headers.at(hook);
        const rules = is<CallableHeader>(header) ? header.external : null;
        if (rules === null) {
            this.methods = true;
        }
        return rules === null || !headers.rules(rules).effects.mayFail;
    }

    private read(this: mut<Search>, headers: Headers, bindings: Bindings, declaration: DeclarationId): uint32 {
        const position = rowCount(this.owners);
        this.known.insert(declaration.position, 0, position);
        appendRow(this.owners, new Owner(declaration));
        const types = headers.types();
        for (let at: uint32 = 0; at < bindings.fieldCount(declaration); at += 1) {
            const field = headers.at(bindings.fieldAt(declaration, at));
            if (is<FieldHeader>(field) && field.access.value()) {
                this.add(types.open(field.type) ? position : 0, field.type);
            }
        }
        return position;
    }

    private nominal(this: mut<Search>, headers: Headers, bindings: Bindings, part: Part): boolean {
        const types = headers.types();
        const declaration = types.nominalOwner(part.type);
        const found = this.known.lookup(declaration.position, 0);
        if (found === null && !this.hook(headers, declaration)) {
            return false;
        }
        const position = found ?? this.read(headers, bindings, declaration);
        let owner = editRow(this.owners, position);
        appendRow(owner.users, part);
        let inputs = new IdList<TypeRow>();
        for (let at: uint32 = 0; at < owner.owned.count(); at += 1) {
            inputs.append(types.argument(part.type, owner.owned.leftAt(at)));
        }
        while (inputs.count() !== 0) {
            const input = inputs.pop();
            this.add(part.owner, input);
        }
        return true;
    }

    private variable(this: mut<Search>, types: Types, part: Part): void {
        const variable = types.variable(part.type);
        if (assumes(types, part.type, plainStorage)) {
            return;
        }
        let owner = editRow(this.owners, part.owner);
        const declaration = owner.declaration;
        if (declaration === null || !declaration.same(variable.declaration)) {
            if (!offersCopy(types, part.type, implicitCopy)) {
                this.open = true;
            }
            return;
        }
        if (owner.owned.insert(variable.position, 0, 0) !== null) {
            return;
        }
        for (let at: uint32 = 0; at < rowCount(rowAt(this.owners, part.owner).users); at += 1) {
            const user: Part = rowAt(rowAt(this.owners, part.owner).users, at);
            const input = types.argument(user.type, variable.position);
            this.add(user.owner, input);
        }
    }

    // The answer for a part is part of the answer for the whole.
    private takes(this: mut<Search>, answer: Release): boolean {
        if (answer.same(releaseMethods)) {
            this.methods = true;
        }
        if (answer.same(releaseOpen)) {
            this.open = true;
        }
        return !answer.same(releaseFails);
    }

    // False if the release can fail whatever the cleanup methods do.
    private visit(this: mut<Search>, headers: Headers, bindings: Bindings, part: Part): boolean {
        const types = headers.types();
        const type = part.type;
        const answer = part.owner === 0 ? this.answers.lookup(type.position, 0) : null;
        if (answer !== null) {
            return this.takes(new Release(answer));
        }
        const kind = types.kind(type);
        if (fallibleEnd(kind)) {
            return false;
        }
        if (undecided(kind)) {
            this.open = true;
        }
        if (kind.same(kindNominal)) {
            return this.nominal(headers, bindings, part);
        }
        if (kind.same(kindVariable)) {
            this.variable(types, part);
        }
        if (kind.same(kindUnion) || kind.same(kindRecord)) {
            for (let at: uint32 = 0; at < types.partCount(type); at += 1) {
                const inner = types.part(type, at);
                this.add(part.owner, inner);
            }
            return true;
        }
        const at = ownedAt(types, type);
        if (at !== null) {
            const inner = types.argument(type, at);
            this.add(part.owner, inner);
        }
        return true;
    }

    run(this: mut<Search>, headers: Headers, bindings: Bindings, type: TypeId): Release {
        appendRow(this.owners, new Owner(null));
        this.add(0, type);
        while (rowCount(this.pending) !== 0) {
            const part = popRow(this.pending);
            this.steps += 1;
            if (!this.visit(headers, bindings, part)) {
                return releaseFails;
            }
        }
        if (this.open) {
            return releaseOpen;
        }
        return this.methods ? releaseMethods : releaseQuiet;
    }
}

// Which type argument is the type of the values that a value of this type owns. A slice owns nothing.
function ownedAt(types: Types, type: TypeId): uint32 | null {
    const kind = types.kind(type);
    if (kind.same(kindArray)) {
        return types.emptyExtent(types.extent(type)) ? null : insideAt(kind);
    }
    if (kind.same(kindWord) || kind.same(kindUnsafeCell)) {
        return 0;
    }
    return grows(kind) ? insideAt(kind) : null;
}

function plain(kind: Kind): boolean {
    return (
        !kind.same(kindNominal) &&
        !kind.same(kindUnion) &&
        !kind.same(kindRecord) &&
        !kind.same(kindArray) &&
        !grows(kind) &&
        !kind.same(kindVariable) &&
        !kind.same(kindWord) &&
        !kind.same(kindUnsafeCell) &&
        !fallibleEnd(kind) &&
        !undecided(kind)
    );
}

// The answers for the types that were asked.
export class Releases {
    private answers: PairIndex;
    // How many parts were looked at. The one who pays for them sets it back.
    work: uint32;

    constructor() {
        this.answers = new PairIndex();
        this.work = 0;
    }

    of(this: mut<Releases>, headers: Headers, bindings: Bindings, type: TypeId): Release {
        if (plain(headers.types().kind(type))) {
            return releaseQuiet;
        }
        const known = this.answers.lookup(type.position, 0);
        if (known !== null) {
            return new Release(known);
        }
        let search = new Search(this.answers);
        const result = search.run(headers, bindings, type);
        this.work += search.steps;
        this.answers.insert(type.position, 0, result.rank);
        return result;
    }
}
