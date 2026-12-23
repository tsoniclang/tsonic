import { PairIndex } from "../base/pair-index.js";
import { InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Span } from "../source/span.js";
import { Routine } from "../syntax/declaration.js";
import { routineMethod } from "../syntax/declaration-roles.js";
import { kindNominal } from "../types/domains.js";
import { noArguments, type TypeId } from "../types/type-rows.js";
import { Contents } from "./contents.js";
import type { Layouts } from "./layouts.js";

// The methods of every class inside of a sendable type. Each class has to be sendable too, so all of its methods count.
export function reliedMethods(bindings: Bindings, headers: Headers, layouts: Layouts, type: TypeId): List<InstanceKey> {
    const types = headers.types();
    const syntax = bindings.syntax();
    let methods = createList<InstanceKey>();
    const inside = new Contents(headers, layouts, type, true);
    for (let position: uint32 = 0; position < inside.count(); position += 1) {
        const part = inside.at(position);
        if (!types.kind(part).same(kindNominal)) continue;
        const owner = types.nominalOwner(part).position;
        for (let member = owner + 1; member < syntax.definitionCount() && syntax.belongsTo(member, owner); member += 1) {
            const data = syntax.production(syntax.definition(member));
            if (!is<Routine>(data) || !data.modifiers.role.same(routineMethod)) continue;
            appendRow(methods, new InstanceKey(bindings.declarationAt(member), part, noArguments));
        }
    }
    return move(methods);
}

// Whether the values that can live across a suspension can go to another thread. Asked while the bodies are read, because
// the answer costs work.
export class Reliances {
    private answers: PairIndex;

    constructor() { this.answers = new PairIndex(); }

    known(type: TypeId): boolean { return this.answers.lookup(type.position, 0) !== null; }

    // False if the work is refused.
    include(this: mut<Reliances>, bindings: Bindings, headers: Headers, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        const allowed = headers.sendable(bindings.syntax(), type, reports, site);
        if (reports.stopped()) return false;
        this.answers.insert(type.position, 0, allowed ? 1 : 0);
        return true;
    }

    sendable(type: TypeId): boolean {
        const answer = this.answers.lookup(type.position, 0);
        if (answer === null) throw new Error("Nobody has asked whether the type is sendable");
        return answer === 1;
    }
}
