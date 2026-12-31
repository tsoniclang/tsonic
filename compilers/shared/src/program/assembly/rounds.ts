import type { Source } from "../applications/translation.js";
import { IdList } from "../../base/identity/list.js";
import { InstanceKey } from "../../core/storage/key.js";
import { MadeText } from "../../diagnostics/made.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { ComputedText } from "../../evaluate/operations/computed.js";
import { Surroundings } from "../../names/resolution/computed.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import { byteLength, SourceText } from "../../platform/text.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { parseComputed } from "../../syntax/declarations/computed.js";
import { noArguments, type TypeId, type TypeList, type TypeRow } from "../../types/rows/type-rows.js";
import { bind } from "../projection/applications.js";
import type { Bodies } from "../search/bodies.js";
import type { Constants } from "../evaluation/constants.js";
import { type Made, MadeFunction } from "../rows/made.js";
import { Order } from "../evaluation/prerequisites.js";
import { formOf } from "../templates/requests.js";
import { Progress, Roots, type Waiting } from "../search/waiting.js";

// What a text means at its place: the types of its names, those of the list first, and the type of the function.
class Closed {
    readonly types: TypeList;
    readonly form: TypeId;

    constructor(types: owned<TypeList>, form: TypeId) {
        this.types = move(types);
        this.form = form;
    }
}

// Makes the functions of all places of `code` that the program can come to. A round takes the places that are known, computes
// their texts in one group, and adds the functions. These can lead to more places.
export class Rounds {
    private bindings: mut<Bindings, bindings>;
    private tasks: mut<HeaderTasks, tasks>;
    private bodies: mut<Bodies, bodies>;
    private constants: mut<Constants, constants>;
    private made: mut<Made, made>;

    constructor(
        bindings: mut<Bindings>,
        tasks: mut<HeaderTasks>,
        bodies: mut<Bodies>,
        constants: mut<Constants>,
        made: mut<Made>,
    ) {
        this.bindings = bindings;
        this.tasks = tasks;
        this.bodies = bodies;
        this.constants = constants;
        this.made = made;
    }

    // `reader` is the package that is compiled. False after a finding. The round is completed first, so that its other texts have theirs too.
    run(this: mut<Rounds>, reader: string, reports: mut<Reports>): boolean {
        let progress = new Progress(reader);
        const ready = this.constants.requests.ready();
        let round: uint32 = 0;
        while (true) {
            let headers = this.tasks.view();
            const empty: Source | null = null;
            const roots = new Roots(this.bindings, this.constants.requests, ready, empty);
            const waiting = this.bodies.waiting(roots, headers, progress, reports);
            if (reports.stopped()) {
                return false;
            }
            if (headers.types().calculations.waiting()) {
                let order = new Order(this.constants.evaluations, this.bodies, this.constants.requests);
                if (!order.drain(this.bindings, this.tasks, reports)) {
                    return false;
                }
                if (rowCount(waiting) === 0) {
                    continue;
                }
            }
            if (rowCount(waiting) === 0) {
                return true;
            }
            const first = rowAt(waiting, 0);
            if (first.text) {
                if (!reports.canNest(round)) {
                    const calls = progress.applications(this.bindings, this.tasks.view(), first.application);
                    return reports.textDepthLimit(round, this.bindings.syntax().calleeSpan(first.place), move(calls));
                }
                round += 1;
            }
            if (!this.round(waiting, progress, reports) || reports.hasErrors()) {
                return false;
            }
        }
    }

    // False if the work is refused, or if nothing of the round can run.
    private round(this: mut<Rounds>, waiting: List<Waiting>, progress: Progress, reports: mut<Reports>): boolean {
        let order = new Order(this.constants.evaluations, this.bodies, this.constants.requests);
        const reached = order.texts(this.bindings, this.tasks, waiting, reports);
        if (reached === null) {
            return false;
        }
        let headers = this.tasks.view();
        const texts = this.constants.texts(this.bindings, headers, this.bodies, reached, reports);
        if (texts === null) {
            return false;
        }
        if (!rowAt(waiting, 0).text) {
            for (let i: uint32 = 0; i < rowCount(waiting); i += 1) {
                const application = rowAt(waiting, i).application;
                if (application === null) {
                    throw new Error("Missing application of a size");
                }
                if (bind(headers, application.key, application.site, reports) === null) {
                    return false;
                }
            }
            return true;
        }
        let added = new IdList<Declaration>();
        for (let i: uint32 = 0; i < rowCount(texts); i += 1) {
            const text = rowAt(texts, i);
            const id = text === null ? null : this.add(rowAt(waiting, i), text, progress, reports);
            if (reports.stopped()) {
                return false;
            }
            if (id !== null) {
                added.append(id);
            }
        }
        return this.check(added, reports);
    }

    // The type parameters around have the types of the instance. Null if the work is refused.
    private closed(
        this: mut<Rounds>,
        waiting: Waiting,
        text: ComputedText,
        around: Surroundings,
        reports: mut<Reports>,
    ): Closed | null {
        let types = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < text.types.count(); i += 1) {
            types.append(text.types.at(i));
        }
        const written = formOf(this.bodies.source(waiting.owner).rows(), waiting.place);
        const applied = waiting.application;
        if (applied === null) {
            return new Closed(move(types), written);
        }
        let headers = this.tasks.view();
        const context = bind(headers, applied.key, applied.site, reports);
        if (context === null) {
            return null;
        }
        for (let i: uint32 = 0; i < around.binders.count(); i += 1) {
            const parameter = headers.typeAt(around.binders.at(i));
            if (parameter === null) {
                throw new Error("Missing type parameter");
            }
            const type = context.project(headers, parameter, applied.site, reports);
            if (type === null) {
                return null;
            }
            types.append(type);
        }
        const form = context.project(headers, written, applied.site, reports);
        return form === null ? null : new Closed(move(types), form);
    }

    // The function of one text, without its body. Null after a finding.
    private add(
        this: mut<Rounds>,
        waiting: Waiting,
        text: ComputedText,
        progress: Progress,
        reports: mut<Reports>,
    ): DeclarationId | null {
        const before = reports.findingCount();
        const around = Surroundings.of(this.bindings, waiting.owner);
        const closed = this.closed(waiting, text, around, reports);
        if (closed === null) {
            return null;
        }
        const site = this.bindings.syntax().calleeSpan(waiting.place);
        const bytes = byteLength(text.text);
        if (bytes === null) {
            throw new Error("Invalid scalar in generated text");
        }
        if (!reports.admitText(bytes, site)) {
            return null;
        }
        const unit = this.bindings.nextText(around.home, new SourceText(text.text, bytes));
        const number = unit.key().text();
        if (number === null) {
            throw new Error("Expected a text");
        }
        const applications = progress.applications(this.bindings, this.tasks.view(), waiting.application);
        reports.addText(number, new MadeText(site, text.text, move(applications)));
        const file = parseComputed(move(unit), around.names(this.bindings), reports);
        if (file === null) {
            return null;
        }
        const task = this.tasks.taskCount();
        const id = around.append(this.bindings, move(file), text.types.count(), reports);
        if (id === null) {
            this.tasks.extend(this.bindings);
        }
        if (id === null || !this.tasks.append(this.bindings, id, closed.types, closed.form, reports)) {
            return null;
        }
        let order = new Order(this.constants.evaluations, this.bodies, this.constants.requests);
        if (!order.further(this.bindings, this.tasks, task, reports) || !this.tasks.settle(this.bindings, reports)) {
            return null;
        }
        // A header with a finding is not there, so the body cannot be checked.
        if (reports.findingCount() !== before) {
            return null;
        }
        this.made.add(
            waiting.place,
            waiting.key(),
            new MadeFunction(new InstanceKey(id, null, noArguments, null), closed.form),
        );
        return id;
    }

    // The bodies, each with what it needs before.
    private check(this: mut<Rounds>, added: IdList<Declaration>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < added.count(); i += 1) {
            const id = added.at(i);
            let one = new IdList<Declaration>();
            one.append(id);
            let order = new Order(this.constants.evaluations, this.bodies, this.constants.requests);
            if (order.follow(this.bindings, this.tasks, one, reports)) {
                this.bodies.add(id);
            }
            if (reports.stopped()) {
                return false;
            }
        }
        return true;
    }
}
