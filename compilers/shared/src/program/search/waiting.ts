import { bind } from "../projection/applications.js";
import { SelectedCall, StaticCalculation, StaticValue, type TypeRow } from "../../types/rows/type-rows.js";
import { CalculationSite, Request } from "../../types/rows/environments.js";
import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { IdList } from "../../base/identity/list.js";
import type { Source } from "../applications/translation.js";
import type { Initializers } from "../templates/initializers.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { OrderedPositions } from "../../base/order/order.js";
import type { InstanceKey } from "../../core/storage/key.js";
import { Application } from "../../diagnostics/made.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type owned,
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Required, type TypedExpression } from "../../typing/rows/expressions.js";
import { Followed } from "../applications/demand.js";
import { Applied } from "../templates/requests.js";
import { Search, type SearchInputs } from "./search.js";
import { generic } from "../applications/translation.js";
import { appliedText } from "../types/type-text.js";

// A required calculation that must finish before following an application further.
export class Waiting implements ImplicitlyCopyable {
    readonly place: NodeId;
    readonly text: boolean;
    readonly owner: DeclarationId;
    // Null if the function around is not generic.
    readonly application: Applied | null;

    // First demand, even if expansion waited for a size. Zero for an ordinary definition.
    readonly instance: uint32;

    constructor(place: NodeId, owner: DeclarationId, application: Applied | null, text: boolean, instance: uint32) {
        this.instance = instance;
        this.text = text;
        this.place = place;
        this.owner = owner;
        this.application = application;
    }

    key(): InstanceKey | null {
        return this.application === null ? null : this.application.key;
    }
}

class Found {
    rows: List<Waiting>;
    private seen: PairIndex;

    constructor() {
        this.rows = createList<Waiting>();
        this.seen = new PairIndex();
    }

    add(this: mut<Found>, row: Waiting): void {
        if (this.seen.insert(row.place.position, row.instance, 0) === null) {
            appendRow(this.rows, row);
        }
    }

    direct(this: mut<Found>, owner: DeclarationId, rows: TypedRows): void {
        for (let i: uint32 = 0; rows.hasRequests && i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            const meaning = row.meaning;
            if (is<Required>(meaning) && meaning.made) {
                this.add(new Waiting(row.node, owner, null, true, 0));
            }
        }
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
            this.direct(owner, rowAt(rows.arrows, i).rows);
        }
    }
}

// Whether one of them is in an application of a generic function.
export function hasApplication(waiting: List<Waiting>): boolean {
    for (let i: uint32 = 0; i < rowCount(waiting); i += 1) {
        if (rowAt(waiting, i).application !== null) {
            return true;
        }
    }
    return false;
}

// What the searches of the rounds have done. The next one goes on from there: it follows the functions that are new, and stops at
// every application that is known.
export class Progress {
    // There is always one row, so that a search can take it.
    followed: List<Followed>;
    pending: List<uint32>;
    texts: Found;
    seeded: boolean;
    instances: uint32;
    claimed: uint32;
    definitions: uint32;
    // The package that is compiled. A finding does not show it the private types of other packages.
    private readonly reader: string;

    constructor(reader: owned<string>) {
        this.reader = reader;
        this.followed = createList<Followed>();
        appendRow(this.followed, new Followed());
        this.pending = createList<uint32>();
        this.texts = new Found();
        this.seeded = false;
        this.instances = 0;
        this.claimed = 0;
        this.definitions = 0;
    }

    takeTexts(this: mut<Progress>): List<Waiting> {
        const result = ordered(this.texts.rows);
        this.texts = new Found();
        return move(result);
    }

    // The applications that lead to this one, from itself to the one that a function without type parameters asks for.
    applications(bindings: Bindings, headers: Headers, application: Applied | null): List<Application> {
        let result = createList<Application>();
        const followed = rowAt(this.followed, 0);
        const first = application === null ? null : followed.keys.lookup(application.key);
        let position = first === null ? null : first.position;
        while (position !== null) {
            const key = followed.keys.at(position);
            if (key.made() || !generic(bindings, headers, key.declaration())) {
                break;
            }
            const reason = followed.requests.at(new Id<InstanceKey>(position));
            appendRow(result, new Application(appliedText(bindings, headers, key, this.reader), reason.place));
            position = reason.asker;
        }
        return move(result);
    }
}

// Module initializers and early questions can call a generic function before an ordinary entry does.
export class Roots {
    readonly bindings: borrow<Bindings, bindings>;
    private readonly constants: borrow<Initializers, constants>;
    private readonly ready: borrow<IdList<Declaration>, ready>;
    private readonly source: borrow<Source | null, source>;

    constructor(bindings: Bindings, constants: Initializers, ready: IdList<Declaration>, source: Source | null) {
        this.bindings = bindings;
        this.constants = constants;
        this.ready = ready;
        this.source = source;
    }

    seed(headers: mut<Headers>, search: mut<Search>, reports: mut<Reports>): void {
        const source: borrow<Source | null> = this.source;
        if (source !== null) {
            search.demand.calls(headers, source.declaration, source.body, reports);
        }
        for (let i: uint32 = 0; i < this.ready.count() && !reports.stopped(); i += 1) {
            const item = this.constants.source(this.ready.at(i));
            search.demand.calls(headers, item.declaration, item.body, reports);
        }
    }
}

// All places of `code` that the program can come to and that have no function yet: those of the functions that are not generic,
// and those of the instances that these need. The rounds before have made the functions of everything that is known, so only the
// new functions and instances have such places. They have the order of the source, and at one place that of the search.
export function waitingIn(
    roots: Roots,
    headers: mut<Headers>,
    inputs: mut<SearchInputs>,
    progress: mut<Progress>,
    reports: mut<Reports>,
): List<Waiting> {
    // A discovery round may instantiate a class before its static
    // prerequisites run. Keep its speculative layouts local to the round.
    const components = headers.types().layouts.components.count();
    let sizes = createList<Waiting>();
    const bindings: borrow<Bindings> = roots.bindings;
    let search = new Search(bindings);
    search.resume(exchangeRow(progress.followed, 0, new Followed()), progress.claimed);
    if (!progress.seeded) {
        roots.seed(headers, search, reports);
    }
    progress.seeded = true;
    const first = progress.definitions;
    for (let i = first; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        if (!headers.hasBody(bindings, id) || generic(bindings, headers, id)) {
            continue;
        }
        search.demand.reserveDefinition(headers, id, reports);
    }
    const previous = rowCount(progress.pending);
    let resume = createList<uint32>();
    let index: uint32 = 0;
    while (true) {
        const position = index < previous ? rowAt(progress.pending, index) : search.next(headers, inputs, reports);
        if (index < previous) {
            index += 1;
        }
        if (position === null) {
            if (search.answer(headers, reports)) {
                continue;
            }
            break;
        }
        const application = new Applied(search.demand.key(position), search.demand.requested(position));
        if (headers.types().calculations.hasDeferred()) {
            const request = missing(bindings, headers, application, reports);
            if (request !== null) {
                if (
                    request.requireTrue ||
                    is<TypeApplication>(bindings.syntax().production(request.node)) ||
                    bindings.memberAt(bindings.memberSite(request.node) ?? request.node) !== null
                ) {
                    headers.editTypes().calculations.request(request);
                } else {
                    appendRow(
                        sizes,
                        new Waiting(request.node, application.key.declaration(), application, false, position + 1),
                    );
                }
                appendRow(resume, position);
                continue;
            }
        }
        search.demand.asker = position;
        const requests = search.requests(headers, inputs, application, null, reports);
        if (requests === null) {
            if (headers.types().calculations.waiting()) {
                appendRow(resume, position);
            }
            continue;
        }
        for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
            const target = rowAt(requests, i);
            if (target.made) {
                progress.texts.add(
                    new Waiting(target.fragment, application.key.declaration(), application, true, position + 1),
                );
            }
        }
    }
    progress.pending = move(resume);
    progress.claimed = search.claimed();
    progress.definitions = bindings.count();
    exchangeRow(progress.followed, 0, move(search).leave());
    // The search has checked them. One with a finding is not there.
    for (let i = first; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        if (!bindings.hasRequests(id) || !inputs.templates.sources.has(id) || generic(bindings, headers, id)) {
            continue;
        }
        progress.texts.direct(id, inputs.templates.sources.at(id).rows());
    }
    if (rowCount(sizes) !== 0 || headers.types().calculations.waiting()) {
        let types = headers.editTypes();
        while (types.layouts.components.count() > components) {
            types.layouts.components.pop();
        }
        return ordered(sizes);
    }
    return progress.takeTexts();
}

function ordered(rows: List<Waiting>): List<Waiting> {
    const count = rowCount(rows);
    const order = new OrderedPositions(count, (left, right) => {
        const before = rowAt(rows, left);
        const after = rowAt(rows, right);
        if (!before.place.same(after.place)) {
            return before.place.position < after.place.position ? -1 : 1;
        }
        return before.instance === after.instance ? 0 : before.instance < after.instance ? -1 : 1;
    });
    let result = createList<Waiting>();
    for (let i: uint32 = 0; i < count; i += 1) {
        appendRow(result, rowAt(rows, order.at(i)));
    }
    return move(result);
}

// The first unresolved input stops this application. Earlier answers may decide
// the arguments of later uses, so project in their original demand order.
function missing(
    bindings: Bindings,
    headers: mut<Headers>,
    application: Applied,
    reports: mut<Reports>,
): Request | null {
    const key = application.key;
    if (headers.types().calculations.deferred(key.declaration(), 0) === null) {
        return null;
    }
    const context = bind(headers, key, application.site, reports);
    if (context === null) {
        return null;
    }
    for (let i: uint32 = 0; ; i += 1) {
        const use = headers.types().calculations.deferred(key.declaration(), i);
        if (use === null) {
            return null;
        }
        const term = use.requireTrue
            ? context.scope().projectCheck(headers, use.term, application.site, reports)
            : context.project(headers, use.term, application.site, reports);
        if (term === null) {
            return null;
        }
        if (use.requireTrue) {
            if (!headers.types().satisfied(term)) {
                const scope = context.scope();
                const target = scope.application(key.declaration(), key.owner, application.site);
                const path = scope.checkPath(headers, use, target, reports);
                return path === null
                    ? null
                    : new Request(term, use.environment, new CalculationSite(use.node, application.site), true, path);
            }
            continue;
        }
        if (headers.types().calculations.answer(term) !== null || is<StaticValue>(headers.types().at(term).shape)) {
            continue;
        }
        const shape = headers.types().at(term).shape;
        const op = is<StaticCalculation>(shape) ? shape.operation : null;
        if (is<SelectedCall>(op) && is<TypeApplication>(bindings.syntax().production(use.node))) {
            let inputs = new IdList<TypeRow>();
            for (let j: uint32 = 0; j < op.actuals.count; j += 1) {
                inputs.append(headers.types().argument(op.actuals, j));
            }
            const scope = headers.editTypes().environment(op.target, inputs, op.self);
            return Request.value(term, scope, use.node, application.site);
        }
        if (is<SelectedCall>(op) && op.self !== null && bindings.associated(op.target) !== null) {
            const receiver = headers.receiver(op.self, reports, application.site);
            if (receiver === null) {
                return null;
            }
            return new Request(term, receiver, new CalculationSite(use.node, application.site), use.requireTrue, null);
        }
        return new Request(
            term,
            use.environment,
            new CalculationSite(use.node, application.site),
            use.requireTrue,
            null,
        );
    }
}
