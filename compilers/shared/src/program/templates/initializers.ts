import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { ClassValue, ConstantValue } from "../../names/declarations/symbol.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import { request, type Source } from "../applications/translation.js";

// Of the files for all targets that are not in force.
function exportedConstants(bindings: Bindings): PairIndex {
    let result = new PairIndex();
    const syntax = bindings.syntax();
    for (let form = syntax.modules; form < syntax.formEnd(); form += 1) {
        const file = syntax.file(form);
        for (let word: uint32 = 0; word < file.parsed.rows.words.count(); word += 1) {
            const value = bindings.exportedValue(new Id<string>(file.nameBase + word));
            if (is<ConstantValue>(value)) {
                result.insert(value.owner.position, 0, 0);
            }
            if (!is<ClassValue>(value)) {
                continue;
            }
            const owner = value.owner.position;
            for (let next = owner + 1; next < bindings.count() && syntax.belongsTo(next, owner); next += 1) {
                const data = syntax.production(syntax.definition(next));
                if (is<ModuleConstant>(data) && !data.restricted) {
                    result.insert(next, 0, 0);
                }
            }
        }
    }
    return move(result);
}

// The module constants of a project in declaration order, with their checked initializers.
export class Initializers {
    private declarations: IdList<Declaration>;
    private sources: Arena<Source>;
    private positions: PairIndex;
    private failed: PairIndex;
    // The constants of a file for all targets that it does not export. Only what needs them asks for them.
    private passive: PairIndex;
    // The pattern of each name that is taken from one, and the number of each pattern.
    private wholes: PairIndex;
    private patterns: PairIndex;

    constructor() {
        this.declarations = new IdList<Declaration>();
        this.sources = new Arena<Source>();
        this.positions = new PairIndex();
        this.failed = new PairIndex();
        this.passive = new PairIndex();
        this.wholes = new PairIndex();
        this.patterns = new PairIndex();
    }

    // The patterns have the last numbers, because the program has only their names.
    number(this: mut<Initializers>, bindings: Bindings, tasks: mut<HeaderTasks>): void {
        const syntax = bindings.syntax();
        const offered = exportedConstants(bindings);
        let patterns = new IdList<Declaration>();
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            const node = bindings.definition(id);
            const whole = bindings.whole(id);
            const part = !whole.same(id);
            if (bindings.associated(id) !== null || bindings.quotedConstant(node)) {
                continue;
            }
            if (!part && !is<ModuleConstant>(syntax.production(node))) {
                continue;
            }
            if (syntax.outlined(node) && offered.lookup(i, 0) === null) {
                this.passive.insert(i, 0, 0);
            }
            if (part) {
                this.wholes.insert(i, 0, whole.position);
            }
            if (bindings.isPattern(id)) {
                patterns.append(id);
            } else {
                this.add(tasks, id);
            }
        }
        for (let i: uint32 = 0; i < patterns.count(); i += 1) {
            const number = this.count();
            this.patterns.insert(patterns.at(i).position, 0, number);
            this.add(tasks, patterns.at(i));
        }
    }

    private add(this: mut<Initializers>, tasks: mut<HeaderTasks>, id: DeclarationId): void {
        tasks.number(id, this.count());
        this.declarations.append(id);
    }

    // The declaration that has the initializer.
    private key(id: DeclarationId): uint32 {
        return this.wholes.lookup(id.position, 0) ?? id.position;
    }

    count(): uint32 {
        return this.declarations.count();
    }
    at(position: uint32): DeclarationId {
        return this.declarations.at(position);
    }

    // The number of the constant whose initializer gives the value of this one.
    whole(position: uint32): uint32 {
        return this.patterns.lookup(this.key(this.at(position)), 0) ?? position;
    }

    asked(id: DeclarationId): boolean {
        return this.passive.lookup(id.position, 0) === null;
    }

    has(id: DeclarationId): boolean {
        return this.positions.lookup(this.key(id), 0) !== null;
    }

    keep(this: mut<Initializers>, id: DeclarationId, source: owned<Source>): void {
        const key = this.key(id);
        this.positions.insert(key, 0, this.sources.add(move(source)).position);
    }

    source(id: DeclarationId): borrow<Source, this> {
        const position = this.positions.lookup(this.key(id), 0);
        if (position === null) {
            throw new Error("Missing checked initializer");
        }
        return this.sources.at(new Id<Source>(position));
    }

    // All values are there. What was checked without one of them is checked again, for its findings.
    review(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
        const before = reports.findingCount();
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            if (this.whole(i) !== i || !this.has(id) || !this.source(id).rows().awaiting) {
                continue;
            }
            request(bindings, headers, id, reports);
            if (reports.stopped()) {
                return false;
            }
        }
        return reports.findingCount() === before;
    }

    refused(id: DeclarationId): boolean {
        return this.failed.lookup(this.key(id), 0) !== null;
    }
    fail(this: mut<Initializers>, id: DeclarationId): void {
        const key = this.key(id);
        this.failed.insert(key, 0, 0);
    }

    // Everything that can have a value. The requests in it run, also if it has one already.
    ready(): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            if (this.whole(i) === i && this.has(id) && !this.refused(id)) {
                result.append(id);
            }
        }
        return move(result);
    }
}
