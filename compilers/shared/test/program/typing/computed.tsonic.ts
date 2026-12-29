import { IdList } from "../../../src/base/identity/list.js";
import { BodyStamps } from "../../../src/core/bodies/structure.js";
import { Application, MadeText } from "../../../src/diagnostics/made.js";
import type { Reports } from "../../../src/diagnostics/reports.js";
import { Closure } from "../../../src/names/bindings/closure.js";
import { Surroundings } from "../../../src/names/resolution/computed.js";
import { type Declaration, type DeclarationId, spelling } from "../../../src/names/declarations/declaration.js";
import { Bindings, bindProject } from "../../../src/names/resolution/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import { unitLength } from "../../../src/platform/strings.js";
import { SourceText } from "../../../src/platform/text.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import { Bodies } from "../../../src/program/search/bodies.js";
import { Constants } from "../../../src/program/evaluation/constants.js";
import { Demand, demandCode } from "../../../src/program/applications/demand.js";
import { Evaluations } from "../../../src/program/evaluation/outcomes.js";
import { Order } from "../../../src/program/evaluation/prerequisites.js";
import { ProgramRows } from "../../../src/program/rows/program.js";
import type { Collection } from "../../../src/project/collection.js";
import type { Progress, SourceProject } from "../../../src/project/project.js";
import { type HeaderTasks, resolveHeaders } from "../../../src/signatures/headers/headers.js";
import { AliasHeader, ClassHeader } from "../../../src/signatures/types/publication.js";
import { parseComputed } from "../../../src/syntax/declarations/computed.js";
import { ClassType, type TypeId, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { checkConstructors } from "../../../src/typing/inputs/construction.js";
import { preparePrimitives } from "../../../src/typing/context/context.js";

// Texts in a project without `code`. The project says for each text what `code` would say: the function `place`, the types
// `Own1`, `Own2` of the list, the types `Around1`, `Around2` for the type parameters around, and the function type `Form`.
function named(bindings: Bindings, name: string): DeclarationId | null {
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        if (bindings.syntax().computed(bindings.definition(id))) {
            break;
        }
        if (!bindings.isPattern(id) && spelling(bindings.syntax(), bindings.nameNode(id)) === name) {
            return id;
        }
    }
    return null;
}

function numbered(name: string, number: string): string {
    let text = createText();
    appendText(text, name);
    appendText(text, number);
    return finishText(text);
}

// The type of an alias. A class stands for its constructor.
function closedType(bindings: Bindings, tasks: mut<HeaderTasks>, name: string): TypeId | null {
    const id = named(bindings, name);
    const header = id === null ? null : tasks.at(id);
    if (is<AliasHeader>(header)) {
        return header.target;
    }
    if (id === null || !is<ClassHeader>(header)) {
        return null;
    }
    const shape = tasks.types().at(header.type).shape;
    if (!is<ClassType>(shape)) {
        throw new Error("Expected a class");
    }
    return tasks.editTypes().constructorType(id, shape.actuals.count, header.type);
}

function closedTypes(bindings: Bindings, tasks: mut<HeaderTasks>, name: string, types: mut<IdList<TypeRow>>): void {
    let numbers = createList<string>();
    appendRow(numbers, "1");
    appendRow(numbers, "2");
    for (let i: uint32 = 0; i < rowCount(numbers); i += 1) {
        const type = closedType(bindings, tasks, numbered(name, rowAt(numbers, i)));
        if (type !== null) {
            types.append(type);
        }
    }
}

// Everything that a project does before its texts. False after a finding.
function prepare(
    bindings: Bindings,
    tasks: mut<HeaderTasks>,
    bodies: mut<Bodies>,
    constants: mut<Constants>,
    reports: mut<Reports>,
): boolean {
    constants.requests.number(bindings, tasks);
    let order = new Order(constants.evaluations, bodies, constants.requests);
    if (
        !order.headers(bindings, tasks, reports) ||
        !tasks.settle(bindings, reports) ||
        !order.types(bindings, tasks, null, reports)
    ) {
        return false;
    }
    if (!tasks.finishDomains(bindings, reports) || !tasks.finishStorage(bindings, reports) || reports.hasErrors()) {
        return false;
    }
    const headers = tasks.view();
    return checkConstructors(bindings, headers, reports);
}

// Adds one text and gives its declaration. Null after a finding.
function add(
    bindings: mut<Bindings>,
    tasks: mut<HeaderTasks>,
    order: mut<Order>,
    text: string,
    reports: mut<Reports>,
): DeclarationId | null {
    const place = named(bindings, "place");
    const form = closedType(bindings, tasks, "Form");
    if (place === null || form === null) {
        throw new Error("Missing declarations of a text");
    }
    let closed = new IdList<TypeRow>();
    closedTypes(bindings, tasks, "Own", closed);
    const own = closed.count();
    closedTypes(bindings, tasks, "Around", closed);
    const surroundings = Surroundings.of(bindings, place);
    const unit = bindings.nextText(surroundings.home, new SourceText(text, unitLength(text)));
    const number = unit.key().text();
    if (number === null) {
        throw new Error("Expected a text");
    }
    reports.addText(
        number,
        new MadeText(bindings.syntax().span(bindings.nameNode(place)), text, createList<Application>()),
    );
    const file = parseComputed(move(unit), surroundings.names(bindings), reports);
    if (file === null) {
        return null;
    }
    const task = tasks.taskCount();
    const id = surroundings.append(bindings, move(file), own, reports);
    if (
        id === null ||
        !tasks.append(bindings, id, closed, form, reports) ||
        !order.further(bindings, tasks, task, reports) ||
        !tasks.settle(bindings, reports)
    ) {
        return null;
    }
    return reports.hasErrors() ? null : id;
}

function run(bindings: mut<Bindings>, texts: List<string>, reports: mut<Reports>): uint32 | null {
    const resolved = resolveHeaders(bindings, reports);
    if (resolved === null) {
        return null;
    }
    let tasks: HeaderTasks = move(resolved);
    preparePrimitives(tasks.editTypes());
    let stamps = new BodyStamps();
    let bodies = new Bodies(null, stamps);
    let constants = new Constants(new Evaluations(reports.evaluation()));
    if (!prepare(bindings, tasks, bodies, constants, reports)) {
        return null;
    }
    let roots = new IdList<Declaration>();
    let order = new Order(constants.evaluations, bodies, constants.requests);
    for (let position: uint32 = 0; position < rowCount(texts); position += 1) {
        const id = add(bindings, tasks, order, rowAt(texts, position), reports);
        if (id !== null) {
            roots.append(id);
        }
    }
    if (reports.hasErrors() || !order.follow(bindings, tasks, roots, reports) || reports.hasErrors()) {
        return null;
    }
    let headers = tasks.publish(reports);
    let demand = new Demand(bindings, demandCode);
    for (let position: uint32 = 0; position < roots.count(); position += 1) {
        demand.reserveDefinition(headers, roots.at(position), reports);
    }
    let rows = new ProgramRows();
    if (
        !bodies.prove(bindings, headers, reports) ||
        !constants.finish(demand, headers, bodies, rows, reports) ||
        !bodies.collect(bindings, headers, demand, rows, reports) ||
        !demand.contracts(headers, reports)
    ) {
        return null;
    }
    bodies.finish(0, headers, demand, rows, reports);
    return reports.hasErrors() ? null : rows.instances.count();
}

export class TextCheck {
    readonly reports: Reports;
    // How many functions the program needs that starts at the texts. Null after a finding.
    readonly instances: uint32 | null;

    constructor(reports: owned<Reports>, instances: uint32 | null) {
        this.reports = move(reports);
        this.instances = instances;
    }
}

export class Texts {
    rows: List<string>;

    constructor() {
        this.rows = createList<string>();
    }
}

export function noTexts(): Texts {
    return new Texts();
}
export function addText(texts: mut<Texts>, text: string): void {
    appendRow(texts.rows, text);
}

function collected(collection: mut<Collection>, texts: List<string>, given: owned<Reports>): TextCheck {
    let reports = move(given);
    let closure = new Closure();
    const items = collection.admitted.take();
    const syntax = collection.discovery.close(
        collection.admitted.catalog,
        collection.admitted.paths,
        closure,
        move(items),
        reports,
    );
    if (syntax === null) {
        return new TextCheck(move(reports), null);
    }
    let bindings = bindProject(move(syntax), closure, reports);
    if (!is<Bindings>(bindings)) {
        return new TextCheck(move(reports), null);
    }
    const instances = run(bindings, texts, reports);
    return new TextCheck(move(reports), instances);
}

function progressed(progress: owned<Progress>, texts: List<string>): TextCheck {
    const reports = move(progress.reports);
    progress.reports = null;
    if (reports === null) {
        throw new Error("Missing reports");
    }
    return collected(progress.collection, texts, move(reports));
}

export function checkTexts(project: mut<SourceProject>, texts: Texts): TextCheck {
    const progress = project.finish();
    if (progress === null) {
        throw new Error("Finished project");
    }
    return progressed(move(progress), texts.rows);
}

export function instances(check: TextCheck): uint32 | null {
    return check.instances;
}
export function findings(check: TextCheck): uint32 {
    return check.reports.findingCount();
}
export function stopped(check: TextCheck): boolean {
    return check.reports.stopped();
}
export function code(check: TextCheck, position: uint32): string {
    return check.reports.codeAt(position).name;
}
// The number of the text with the finding, or null for a module.
export function text(check: TextCheck, position: uint32): uint32 | null {
    return check.reports.spanAt(position).key().text();
}
export function start(check: TextCheck, position: uint32): uint32 {
    return check.reports.spanAt(position).start();
}
export function end(check: TextCheck, position: uint32): uint32 {
    return check.reports.spanAt(position).end();
}
