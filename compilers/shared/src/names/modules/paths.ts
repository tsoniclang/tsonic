import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { TextIndex } from "../../base/text/text-index.js";
import { issueLINK01, issueLINK07, issueLINK09 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { type owned, type borrow, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { libraryReservation, type ModuleId } from "../../source/project.js";
import { appendRow, createList, editRow, type List, rowAt } from "../../platform/list.js";
import { TargetSet } from "../../source/catalog.js";
import type { Span } from "../../source/span.js";

// What an import asks for: a logical path in its own package, or the name of a library.
export class Address implements ImplicitlyCopyable {
    readonly owner: string;
    readonly text: string;
    readonly library: boolean;

    constructor(owner: owned<string>, text: owned<string>, library: boolean) {
        this.owner = owner;
        this.text = text;
        this.library = library;
    }
}

export type AddressId = Id<Address>;

// `module` is null if nothing has this address. Then a library name has a reason.
class Answer implements ImplicitlyCopyable {
    readonly module: ModuleId | null;
    readonly reason: string | null;
    readonly several: boolean;
    readonly round: uint32;

    constructor(module: ModuleId | null, reason: owned<string | null>, several: boolean, round: uint32) {
        this.module = module;
        this.reason = reason;
        this.several = several;
        this.round = round;
    }
}

// The answers of one round come together. Two modules for one address in the same round are two owners (LINK02).
// An answer of an earlier round is final.
export class ModulePaths {
    ending: string | null;
    private owners: TextIndex;
    private texts: TextIndex;
    private files: PairIndex;
    private libraries: PairIndex;
    private rows: Arena<Address>;
    private offered: List<TargetSet>;
    private answers: Table<Address, Answer | null>;

    constructor() {
        this.ending = null;
        this.owners = new TextIndex(0xffff_ffff);
        this.texts = new TextIndex(0xffff_ffff);
        this.files = new PairIndex();
        this.libraries = new PairIndex();
        this.rows = new Arena<Address>();
        this.offered = createList<TargetSet>();
        this.answers = new Table<Address, Answer | null>();
    }

    row(id: AddressId): borrow<Address, this> {
        return this.rows.at(id);
    }

    address(this: mut<ModulePaths>, address: Address): AddressId {
        const owner = this.owners.intern(address.owner);
        const text = this.texts.intern(address.text);
        if (owner === null || text === null) {
            throw new Error("Too many paths");
        }
        const next = this.rows.count();
        const prior = address.library ? this.libraries.insert(owner, text, next) : this.files.insert(owner, text, next);
        if (prior !== null) {
            return new Id<Address>(prior);
        }
        // A reserved name has its final answer before any round can supply one.
        const reason = address.library ? libraryReservation(address.text) : null;
        appendRow(this.offered, new TargetSet());
        this.answers.append(reason === null ? null : new Answer(null, reason, false, 0));
        return this.rows.add(address);
    }

    // False if there is an answer already that this one contradicts.
    offer(this: mut<ModulePaths>, id: AddressId, name: string): boolean {
        return editRow(this.offered, id.position).add(name);
    }
    targets(id: AddressId): borrow<TargetSet, this> {
        return rowAt(this.offered, id.position);
    }

    connect(this: mut<ModulePaths>, id: AddressId, module: ModuleId, round: uint32): boolean {
        const prior = this.answers.at(id);
        if (prior === null) {
            this.answers.exchange(id, new Answer(module, null, false, round));
            return true;
        }
        const first = prior.module;
        if (first === null || prior.round !== round) {
            return false;
        }
        this.answers.exchange(id, new Answer(first, null, true, round));
        return true;
    }

    refuse(this: mut<ModulePaths>, id: AddressId, reason: string | null, several: boolean, round: uint32): boolean {
        if (this.answers.at(id) !== null) {
            return false;
        }
        this.answers.exchange(id, new Answer(null, reason, several, round));
        return true;
    }

    answered(id: AddressId): boolean {
        return this.answers.at(id) !== null;
    }

    // Null as long as there is no answer, and also if the answer is no single module.
    destination(id: AddressId): ModuleId | null {
        const answer = this.answers.at(id);
        return answer === null || answer.several ? null : answer.module;
    }

    // Only for an address without a destination.
    finding(id: AddressId, site: Span, written: string): Finding {
        const answer = this.answers.at(id);
        if (answer !== null && answer.several) {
            return Finding.ambiguous(site, written, answer.reason, null);
        }
        if (answer !== null && answer.reason !== null && this.targets(id).listed() !== "") {
            return Finding.explainedName(issueLINK09, site, written, answer.reason, null);
        }
        if (!this.rows.at(id).library) {
            return Finding.named(issueLINK01, site, written, null);
        }
        return Finding.unavailable(issueLINK07, site, written, answer === null ? null : answer.reason);
    }
}
