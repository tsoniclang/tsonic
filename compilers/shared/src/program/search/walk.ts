import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueLINK08 } from "../../diagnostics/codes.js";
import { chargeDependency } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Declaration, type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { bodyOf } from "../../names/bindings/locals.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { NeedHeader } from "../../signatures/inputs/inputs.js";
import { CallableHeader, FieldHeader } from "../../signatures/types/publication.js";
import { Field } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    Application,
    conditionTerms,
    Claim,
    Either,
    Together,
    type TypeRow,
    ClassType,
    ConstructorType,
    InterfaceType,
    LibraryType,
    RecordType,
    Signature,
    type TypeId,
    type TypeRange,
    UnionType,
} from "../../types/rows/type-rows.js";
import type { TypedBody, TypedRows } from "../../typing/rows/body.js";
import {
    ArrowValue,
    DirectCall,
    FunctionReference,
    ModuleRead,
    Shown,
    type TypedExpression,
} from "../../typing/rows/expressions.js";
import type { Local } from "../../typing/rows/locals.js";
import { operandRows } from "../../typing/context/requests.js";
import type { Selected } from "../../typing/rows/targets.js";
import { requirements } from "../projection/deliveries.js";
import { Helper, Named, NeedMember, NeedResult, Reach, signatureNeeded, type Step } from "../templates/dependencies.js";
import type { Initializers } from "../templates/initializers.js";
import { bodyAt, placeOf } from "../templates/requests.js";
import type { Waiting } from "./waiting.js";

// A constant of a file for all targets calls a function of such a file. Its body does not count, so it cannot run.
export function unread(bindings: Bindings, id: DeclarationId, site: NodeId | null, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    if (site === null || !syntax.outlined(bindings.definition(id))) {
        return false;
    }
    const name = bindings.nameNode(id);
    reports.report(Finding.named(issueLINK08, syntax.span(site), spelling(syntax, name), syntax.span(name)));
    return true;
}

// The types that one body names, each once, with the place where it was first seen.
class Names {
    private seen: PairIndex;
    private found: List<Named>;

    constructor() {
        this.seen = new PairIndex();
        this.found = createList<Named>();
    }

    add(this: mut<Names>, site: NodeId, type: TypeId): void {
        if (this.seen.insert(type.position, 0, 0) === null) {
            appendRow(this.found, new Named(site, type));
        }
    }

    push(work: mut<List<Step>>): void {
        for (let i = rowCount(this.found); i > 0; i -= 1) {
            appendRow<Step>(work, rowAt(this.found, i - 1));
        }
    }
}

// What has to be formed before the parts of a type are known: the fields and the cleanup method of a class, or the functions
// of an interface.
export function headersOf(bindings: Bindings, tasks: HeaderTasks, step: Named, work: mut<List<Step>>): void {
    const shape = tasks.types().at(step.type).shape;
    const owner = is<ClassType>(shape) ? shape.declaration : is<InterfaceType>(shape) ? shape.declaration : null;
    if (owner === null) {
        return;
    }
    for (let next = owner.position + 1; next < bindings.count(); next += 1) {
        if (!bindings.syntax().belongsTo(next, owner.position)) {
            return;
        }
        const id = bindings.declarationAt(next);
        if (
            is<ClassType>(shape) &&
            !bindings.hasDropDecorator(id) &&
            !is<Field>(bindings.syntax().production(bindings.definition(id)))
        ) {
            continue;
        }
        if (tasks.at(id) !== null) {
            continue;
        }
        const key = tasks.dependency(id);
        if (key !== null) {
            appendRow<Step>(work, new NeedHeader(step.site, key));
        }
        if (tasks.waitsForResult(id)) {
            appendRow<Step>(work, new NeedResult(step.site, id, false));
        }
    }
}

// A pending claim remains on the work list until its comparison selects the method.
export function followMember(
    bindings: Bindings,
    tasks: mut<HeaderTasks>,
    step: NeedMember,
    work: mut<List<Step>>,
    reports: mut<Reports>,
): boolean {
    const answer = tasks.member(bindings, step.head, step.required, reports);
    if (is<Id<Declaration>>(answer)) {
        appendRow<Step>(work, signatureNeeded(tasks, step.site, answer));
        return true;
    }
    if (!answer || reports.hasErrors()) {
        return false;
    }
    popRow(work);
    const method = tasks.implementation(step.head, step.required);
    if (method !== null) {
        appendRow<Step>(work, new Helper(step.site, method));
    }
    return true;
}

// Finds the code that checked rows can run, and the types whose values they can release. The bodies of a group that runs
// before the project is checked need nothing else.
export class Walk {
    private readonly bindings: borrow<Bindings, bindings>;
    private headers: mut<Headers, headers>;
    private readonly inputs: borrow<Initializers, inputs>;

    constructor(bindings: Bindings, headers: mut<Headers>, inputs: Initializers) {
        this.bindings = bindings;
        this.headers = headers;
        this.inputs = inputs;
    }

    // Whoever gets a value of the interface can call every function behind it. Nobody knows which one here.
    private implementing(
        site: NodeId,
        head: NodeId,
        seen: DeclarationId,
        work: mut<List<Step>>,
        reports: mut<Reports>,
    ): boolean {
        const members = requirements(this.bindings, seen);
        if (!reports.admitWork(chargeDependency, members.count(), this.bindings.syntax().span(site))) {
            return false;
        }
        for (let i = members.count(); i > 0; i -= 1) {
            const method = this.headers.implementation(head, members.at(i - 1));
            if (method !== null) {
                appendRow<Step>(work, new Helper(site, method));
            } else if (is<ClassType>(this.headers.types().at(this.headers.bound(head).receiver).shape)) {
                appendRow<Step>(work, new NeedMember(site, head, members.at(i - 1)));
            }
        }
        return true;
    }

    // A generic body can call the functions of its bounds on a type argument, or show it through them.
    private bounded(
        this: mut<Walk>,
        site: NodeId,
        owner: DeclarationId,
        actuals: TypeRange,
        work: mut<List<Step>>,
        reports: mut<Reports>,
    ): boolean {
        for (let slot: uint32 = 0; slot < actuals.count; slot += 1) {
            const variable = this.headers.editTypes().parameter(owner, slot);
            const bounds = this.headers.types().bounds.conditions(variable);
            const actual = this.headers.types().argument(actuals, slot);
            if (rowCount(bounds) === 0) {
                continue;
            }
            let pending = new IdList<TypeRow>();
            for (let i = rowCount(bounds); i > 0; i -= 1) {
                pending.append(rowAt(bounds, i - 1).predicate);
            }
            let visited = new PairIndex();
            while (pending.count() !== 0) {
                const predicate = pending.pop();
                if (visited.insert(predicate.position, 0, 0) !== null) {
                    continue;
                }
                const shape = this.headers.types().at(predicate).shape;
                if (is<Claim>(shape)) {
                    const seen = this.headers.types().nominalOwner(shape.contract);
                    if (!this.claimed(new Named(site, actual), seen, work, reports)) {
                        return false;
                    }
                } else if (is<Together | Either>(shape)) {
                    const terms = conditionTerms(shape);
                    for (let j = terms.count; j > 0; j -= 1) {
                        pending.append(this.headers.types().argument(terms, j - 1));
                    }
                }
            }
        }
        return true;
    }

    // Whatever the arguments of the interface are.
    private claimed(argument: Named, seen: DeclarationId, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        const receiver = this.headers.claimant(argument.type);
        for (let i: uint32 = 0; i < this.headers.claimCount(receiver); i += 1) {
            const claim = this.headers.claim(receiver, i);
            if (!claim.environment.owner.same(seen)) {
                continue;
            }
            if (!this.implementing(argument.site, claim.head, seen, work, reports)) {
                return false;
            }
        }
        return true;
    }

    private argumentsOf(names: mut<Names>, site: NodeId, actuals: TypeRange): void {
        for (let i: uint32 = 0; i < actuals.count; i += 1) {
            names.add(site, this.headers.types().argument(actuals, i));
        }
    }

    private signature(names: mut<Names>, site: NodeId, type: TypeId): void {
        const types = this.headers.types();
        for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
            names.add(site, types.parameterType(type, i));
        }
        names.add(site, types.resultType(type));
    }

    // A private request follows the selected evaluation implementation, including through a function value.
    private selected(
        this: mut<Walk>,
        names: mut<Names>,
        site: NodeId,
        target: Selected,
        work: mut<List<Step>>,
        reports: mut<Reports>,
    ): boolean {
        if (target.owner !== null) {
            names.add(site, target.owner);
        }
        this.argumentsOf(names, site, target.actuals);
        if (!this.bounded(site, target.declaration, target.actuals, work, reports)) {
            return false;
        }
        if (target.header.external !== null) {
            this.signature(names, site, target.header.signature);
        }
        const body =
            target.header.external === null ? target.declaration : this.bindings.pairedBody(target.declaration, false);
        if (target.bound !== null || body === null) {
            return true;
        }
        const syntax = this.bindings.syntax();
        if (bodyOf(syntax, this.bindings.definition(body)) === null) {
            return true;
        }
        if (!reports.admitWork(chargeDependency, 1, syntax.span(site))) {
            return false;
        }
        appendRow<Step>(work, new Helper(site, body));
        return true;
    }

    private row(
        this: mut<Walk>,
        names: mut<Names>,
        row: TypedExpression,
        work: mut<List<Step>>,
        reports: mut<Reports>,
    ): boolean {
        const value = row.meaning;
        names.add(row.node, row.type);
        if (is<ModuleRead>(value) && value.value === null) {
            if (!reports.admitWork(chargeDependency, 1, this.bindings.syntax().span(row.node))) {
                return false;
            }
            appendRow<Step>(work, new Reach(row.node, this.bindings.whole(this.inputs.at(value.position))));
        }
        if (is<Shown>(value)) {
            const head = value.head;
            return (
                head === null ||
                this.implementing(row.node, head, this.headers.types().nominalOwner(row.type), work, reports)
            );
        }
        if (is<DirectCall>(value)) {
            return this.selected(names, row.node, value.target, work, reports);
        }
        return !is<FunctionReference>(value) || this.selected(names, row.node, value.target, work, reports);
    }

    // Only the declarations that committed calls chose, and the constants that are read.
    private body(
        this: mut<Walk>,
        names: mut<Names>,
        body: TypedBody,
        work: mut<List<Step>>,
        reports: mut<Reports>,
    ): boolean {
        const rows: borrow<TypedRows> = body.rows;
        for (let i = rowCount(rows.arrows); i > 0; i -= 1) {
            if (!this.body(names, rowAt(rows.arrows, i - 1), work, reports)) {
                return false;
            }
        }
        names.add(rows.statements.at(body.root).node, body.result.type);
        for (let i: uint32 = 0; i < rows.locals.count(); i += 1) {
            const local = rows.locals.at(new Id<Local>(i));
            names.add(local.site, local.type);
        }
        for (let i = rows.expressions.count(); i > 0; i -= 1) {
            if (!this.row(names, rows.expressions.at(rows.expressionAt(i - 1)), work, reports)) {
                return false;
            }
        }
        return true;
    }

    // The types come after the calls, which are the more useful place in a finding.
    follow(this: mut<Walk>, body: TypedBody, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        let names = new Names();
        let code = createList<Step>();
        if (!this.body(names, body, code, reports)) {
            return false;
        }
        names.push(work);
        for (let i: uint32 = 0; i < rowCount(code); i += 1) {
            appendRow<Step>(work, rowAt(code, i));
        }
        return true;
    }

    // The same for the text of one `code`. If the function around it is generic, its bounds can be used too.
    text(this: mut<Walk>, outer: TypedRows, waiting: Waiting, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        let names = new Names();
        const place = placeOf(outer, waiting.place);
        const rows: borrow<TypedRows> = bodyAt(outer, place.body);
        const needed = operandRows(rows, place.row);
        for (let i: uint32 = 0; i < needed.count(); i += 1) {
            if (needed.at(i) === 0) {
                continue;
            }
            const row = rows.expressions.at(rows.expressionAt(i));
            const value = row.meaning;
            if (is<ArrowValue>(value) && !this.body(names, rowAt(rows.arrows, value.body), work, reports)) {
                return false;
            }
            if (!this.row(names, row, work, reports)) {
                return false;
            }
        }
        const key = waiting.key();
        if (key !== null) {
            if (key.owner !== null) {
                names.add(waiting.place, key.owner);
            }
            this.argumentsOf(names, waiting.place, key.actuals);
            if (!this.bounded(waiting.place, key.declaration(), key.actuals, work, reports)) {
                return false;
            }
        }
        names.push(work);
        return true;
    }

    // A class or an interface with its type arguments.
    private applied(
        this: mut<Walk>,
        names: mut<Names>,
        step: Named,
        owner: DeclarationId,
        work: mut<List<Step>>,
        reports: mut<Reports>,
    ): boolean {
        const actuals = this.headers.types().actuals(step.type);
        this.argumentsOf(names, step.site, actuals);
        return this.bounded(step.site, owner, actuals, work, reports);
    }

    private declared(names: mut<Names>, site: NodeId, owner: DeclarationId): void {
        for (let i: uint32 = 0; i < this.bindings.fieldCount(owner); i += 1) {
            const field = this.headers.at(this.bindings.fieldAt(owner, i));
            if (is<FieldHeader>(field)) {
                names.add(site, field.type);
            }
        }
    }

    // What a layout of the type names. The fields have their declared types, and the arguments of the class are named beside
    // them, so a family without an end has an end here.
    parts(this: mut<Walk>, step: Named, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        const types = this.headers.types();
        const shape = types.at(step.type).shape;
        const site = step.site;
        let names = new Names();
        if (is<UnionType>(shape)) {
            this.argumentsOf(names, site, shape.alternatives);
        }
        if (is<RecordType>(shape)) {
            this.argumentsOf(names, site, shape.fields);
        }
        if (is<LibraryType>(shape)) {
            this.argumentsOf(names, site, shape.actuals);
        }
        if (is<Application>(shape)) {
            this.argumentsOf(names, site, shape.actuals);
        }
        if (is<Signature>(shape)) {
            this.signature(names, site, step.type);
        }
        if (is<ConstructorType>(shape)) {
            names.add(site, shape.template);
        }
        if (is<ClassType>(shape)) {
            if (!this.applied(names, step, shape.declaration, work, reports)) {
                return false;
            }
            this.declared(names, site, shape.declaration);
            const hook = this.headers.dropHook(shape.declaration);
            if (hook !== null) {
                appendRow<Step>(work, new Helper(site, hook));
            }
        }
        if (is<InterfaceType>(shape)) {
            if (!this.applied(names, step, shape.declaration, work, reports)) {
                return false;
            }
            const members = requirements(this.bindings, shape.declaration);
            for (let i: uint32 = 0; i < members.count(); i += 1) {
                const member = this.headers.at(members.at(i));
                if (is<CallableHeader>(member)) {
                    this.signature(names, site, member.signature);
                }
            }
        }
        names.push(work);
        return true;
    }
}
