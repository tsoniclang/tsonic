import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { OrderedPositions } from "../../base/order/order.js";
import type { InstanceKey } from "../../core/storage/key.js";
import { Application } from "../../diagnostics/made.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Required, type TypedExpression } from "../../typing/rows/expressions.js";
import { Followed } from "../applications/demand.js";
import { Applied } from "../templates/requests.js";
import { Search } from "./search.js";
import type { Templates } from "../templates/templates.js";
import { generic } from "../applications/translation.js";
import { appliedText } from "../types/type-text.js";

// A place of `code` that has no function yet, with the instance of the function around it.
export class Waiting implements ImplicitlyCopyable {
    readonly place: NodeId;
    readonly owner: DeclarationId;
    // Null if the function around is not generic.
    readonly application: Applied | null;

    constructor(place: NodeId, owner: DeclarationId, application: Applied | null) {
        this.place = place;
        this.owner = owner;
        this.application = application;
    }

    key(): InstanceKey | null { return this.application === null ? null : this.application.key; }
}

class Found {
    rows: List<Waiting>;
    private seen: PairIndex;

    constructor() {
        this.rows = createList<Waiting>();
        this.seen = new PairIndex();
    }

    // `instance` has the number of the instance after 0, which stands for a function that is not generic.
    add(this: mut<Found>, row: Waiting, instance: uint32): void {
        if (this.seen.insert(row.place.position, instance, 0) === null) appendRow(this.rows, row);
    }

    direct(this: mut<Found>, owner: DeclarationId, rows: TypedRows): void {
        for (let i: uint32 = 0; rows.hasRequests && i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            const meaning = row.meaning;
            if (is<Required>(meaning) && meaning.made) this.add(new Waiting(row.node, owner, null), 0);
        }
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) this.direct(owner, rowAt(rows.arrows, i).rows);
    }
}

// Whether one of them is in an application of a generic function.
export function hasApplication(waiting: List<Waiting>): boolean {
    for (let i: uint32 = 0; i < rowCount(waiting); i += 1) if (rowAt(waiting, i).application !== null) return true;
    return false;
}

// What the searches of the rounds have done. The next one goes on from there: it follows the functions that are new, and stops at
// every application that is known.
export class Progress {
    // There is always one row, so that a search can take it.
    followed: List<Followed>;
    claimed: uint32;
    definitions: uint32;
    // The package that is compiled. A finding does not show it the private types of other packages.
    private readonly reader: string;

    constructor(reader: string) {
        this.reader = reader;
        this.followed = createList<Followed>();
        appendRow(this.followed, new Followed());
        this.claimed = 0;
        this.definitions = 0;
    }

    // The applications that lead to this one, from itself to the one that a function without type parameters asks for.
    applications(bindings: Bindings, headers: Headers, application: Applied | null): List<Application> {
        let result = createList<Application>();
        const followed = rowAt(this.followed, 0);
        const first = application === null ? null : followed.keys.lookup(application.key);
        let position = first === null ? null : first.position;
        while (position !== null) {
            const key = followed.keys.at(position);
            if (!generic(bindings, headers, key.declaration)) break;
            const reason = followed.requests.at(new Id<InstanceKey>(position));
            appendRow(result, new Application(appliedText(bindings, headers, key, this.reader), reason.place));
            position = reason.asker;
        }
        return move(result);
    }
}

// All places of `code` that the program can come to and that have no function yet: those of the functions that are not generic,
// and those of the instances that these need. The rounds before have made the functions of everything that is known, so only the
// new functions and instances have such places. They have the order of the source, and at one place that of the search.
export function waitingIn(bindings: Bindings, headers: mut<Headers>, templates: mut<Templates>, progress: mut<Progress>,
    reports: mut<Reports>): List<Waiting> {
    let found = new Found();
    let search = new Search(bindings);
    search.resume(exchangeRow(progress.followed, 0, new Followed()), progress.claimed);
    const first = progress.definitions;
    for (let i = first; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        if (!headers.hasBody(bindings, id) || generic(bindings, headers, id)) continue;
        search.demand.reserveDefinition(headers, id, reports);
    }
    while (true) {
        const position = search.next(headers, templates, reports);
        if (position === null) {
            if (search.answer(headers, reports)) continue;
            break;
        }
        const application = new Applied(search.demand.key(position), search.demand.requested(position));
        const requests = search.requests(headers, templates, application, null, reports);
        if (requests === null) continue;
        for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
            const target = rowAt(requests, i);
            if (target.made) found.add(new Waiting(target.fragment, application.key.declaration, application), position + 1);
        }
    }
    progress.claimed = search.claimed();
    progress.definitions = bindings.count();
    exchangeRow(progress.followed, 0, move(search).leave());
    // The search has checked them. One with a finding is not there.
    for (let i = first; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        if (!bindings.hasRequests(id) || !templates.sources.has(id) || generic(bindings, headers, id)) continue;
        found.direct(id, templates.sources.at(id).rows());
    }
    const count = rowCount(found.rows);
    const order = new OrderedPositions(count, (left, right) => {
        const before = rowAt(found.rows, left).place.position;
        const after = rowAt(found.rows, right).place.position;
        return before === after ? 0 : before < after ? -1 : 1;
    });
    let result = createList<Waiting>();
    for (let i: uint32 = 0; i < count; i += 1) appendRow(result, rowAt(found.rows, order.at(i)));
    return move(result);
}
