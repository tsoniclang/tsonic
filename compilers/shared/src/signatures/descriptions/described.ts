// Which types an AST can show. Everything that a type leads to is followed before a node is made, so a reference that a library has
// always leads to a type that can be shown.
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueAST02, issueAST06 } from "../../diagnostics/codes.js";
import { type Code, Unavailable } from "../../diagnostics/detail.js";
import { chargeSpecialization } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { compareScalars } from "../../base/text/text-order.js";
import { type Declaration, type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { parameters } from "../../names/bindings/inputs.js";
import { restParameter } from "../../syntax/tokens/declaration-roles.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type owned,
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type origins,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { Span } from "../../source/span.js";
import { Constructor, Field, Parameter } from "../../syntax/nodes/declaration.js";
import {
    ClassFlags,
    Construction,
    DescribedClass,
    DescribedField,
    DescribedInput,
    DescribedUnion,
    type Descriptions,
} from "../../types/rows/described.js";
import {
    type Kind,
    kindArray,
    kindCallable,
    kindInterface,
    kindList,
    kindNominal,
    kindRecord,
    kindRefined,
    kindSlice,
    kindUnion,
    kindVoid,
    kindNever,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { expandOrigins } from "../../types/relations/origin-projection.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { settledText } from "../relations/declared-text.js";
import { basic, DescribedOrder, ranked, type Unordered } from "./described-order.js";
import { CallableHeader, ClassHeader, FieldHeader } from "../types/publication.js";

// Where a type is asked for. In an instance that is the call that asks for the instance, and `written` the place in the library.
export class Asked implements ImplicitlyCopyable {
    readonly site: Span;
    readonly written: Span | null;

    constructor(site: Span, written: Span | null) {
        this.site = site;
        this.written = written;
    }
}

// A type and how the search came to it.
class Visit implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly from: uint32 | null;
    // From the type before it.
    readonly step: string;
    // The place holds a loan of such a value.
    readonly lent: boolean;

    constructor(type: TypeId, from: uint32 | null, step: owned<string>, lent: boolean) {
        this.type = type;
        this.from = from;
        this.step = step;
        this.lent = lent;
    }
}

class Turn implements ImplicitlyCopyable {
    readonly visit: uint32;
    // Everything public inside of the class was followed.
    readonly leaving: boolean;

    constructor(visit: uint32, leaving: boolean) {
        this.visit = visit;
        this.leaving = leaving;
    }
}

function reasonOf(kind: Kind): string {
    if (kind.same(kindCallable)) {
        return "A function is no data.";
    }
    if (kind.same(kindInterface)) {
        return "An interface does not say which class is behind it.";
    }
    if (kind.same(kindSlice)) {
        return "It is a loan.";
    }
    if (kind.same(kindVoid) || kind.same(kindNever)) {
        return "It has no values.";
    }
    return "This type of the language is not shown.";
}

function joined(first: string, second: string): string {
    let text = createText();
    appendText(text, first);
    appendText(text, second);
    return finishText(text);
}

// More steps than these do not help anybody.
const steps: uint32 = 8;

export class TypeSearch {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly asked: Asked;
    private order: origins<DescribedOrder, bindings>;
    private seen: PairIndex;
    private visits: List<Visit>;
    private pending: List<Turn>;

    constructor(bindings: Bindings, asked: Asked) {
        this.bindings = bindings;
        this.asked = asked;
        this.order = new DescribedOrder(bindings, asked.site);
        this.seen = new PairIndex();
        this.visits = createList<Visit>();
        this.pending = createList<Turn>();
    }

    private push(this: mut<TypeSearch>, visit: Visit): void {
        appendRow(this.pending, new Turn(rowCount(this.visits), false));
        appendRow(this.visits, visit);
    }

    // The first steps from the type that was asked for, as in "field jobs, element".
    private way(from: uint32): string {
        let turns = createList<string>();
        let next: uint32 | null = from;
        while (next !== null) {
            const visit: Visit = rowAt(this.visits, next);
            if (visit.from !== null) {
                appendRow(turns, visit.step);
            }
            next = visit.from;
        }
        const count = rowCount(turns);
        if (count === 0) {
            return "";
        }
        let text = createText();
        appendText(text, " The way to it: ");
        for (let position: uint32 = 0; position < count && position < steps; position += 1) {
            if (position !== 0) {
                appendText(text, ", ");
            }
            appendText(text, rowAt(turns, count - 1 - position));
        }
        appendText(text, count > steps ? ", and so on." : ".");
        return finishText(text);
    }

    private refuse(headers: Headers, visit: uint32, reason: string, reports: mut<Reports>): boolean {
        return this.refuseWith(issueAST02, headers, visit, reason, reports);
    }

    // False, because the search ends.
    private refuseWith(
        code: Code<Unavailable>,
        headers: Headers,
        visit: uint32,
        reason: string,
        reports: mut<Reports>,
    ): boolean {
        const text = settledText(this.bindings, headers, rowAt(this.visits, visit).type);
        const detail = new Unavailable(code.diagnostic, text, joined(reason, this.way(visit)));
        const written = this.asked.written;
        reports.report(
            written === null
                ? Finding.unavailable(code, this.asked.site, text, detail.reason)
                : Finding.explained(detail, this.asked.site, written, createList<Span>()),
        );
        return false;
    }

    // At the last class on the way, because its fields lead further.
    private exceed(headers: Headers, visit: uint32, reports: mut<Reports>): boolean {
        const types: borrow<Types> = headers.types();
        let classes = new IdList<Declaration>();
        let last: TypeId | null = null;
        let next = rowAt(this.visits, visit).from;
        while (next !== null) {
            const row: Visit = rowAt(this.visits, next);
            if (types.kind(row.type).same(kindNominal)) {
                if (last === null) {
                    last = row.type;
                }
                classes.append(types.nominalOwner(row.type));
            }
            next = row.from;
        }
        const limit = "It leads to more types than the project can have instances.";
        if (last === null) {
            return this.refuseWith(issueAST06, headers, visit, limit, reports);
        }
        const syntax = this.bindings.syntax();
        let trail = createList<Span>();
        if (this.asked.written !== null) {
            appendRow(trail, this.asked.written);
        }
        let known = new PairIndex();
        for (let position = classes.count(); position > 0 && known.count() < 3; position -= 1) {
            const id = classes.at(position - 1);
            if (known.insert(id.position, 0, 0) === null) {
                appendRow(trail, syntax.span(this.bindings.nameNode(id)));
            }
        }
        const text = settledText(this.bindings, headers, last);
        const site = syntax.span(this.bindings.nameNode(types.nominalOwner(last)));
        reports.report(
            Finding.explained(
                new Unavailable(issueAST06.diagnostic, text, joined(limit, this.way(visit))),
                site,
                this.asked.site,
                move(trail),
            ),
        );
        return false;
    }

    // Whether a value of the type can hold a loan, also in a private field. Null if the work is refused.
    private holdsLoan(headers: Headers, type: TypeId, reports: mut<Reports>): boolean | null {
        const paths = expandOrigins(headers.types(), type, true, reports, this.asked.site);
        if (paths !== null) {
            return rowCount(paths) !== 0;
        }
        if (reports.stopped()) {
            return null;
        }
        throw new Error("Missing loan paths of a closed type");
    }

    // The public constructor whose inputs are public fields by name and type. Of several it is the one that gives the most
    // fields, and none if two give equally many.
    private construction(
        headers: mut<Headers>,
        type: TypeId,
        fields: List<DescribedField>,
        reports: mut<Reports>,
    ): Construction | null {
        const owner = headers.types().nominalOwner(type);
        const id = this.bindings.initializer(owner);
        if (id === null) {
            if (this.bindings.fieldCount(owner) !== 0) {
                return null;
            }
            return new Construction(createList<DescribedInput>(), createList<DescribedField>());
        }
        const family = this.bindings.openSiblings(id);
        let best: Construction | null = null;
        let tie = false;
        for (let slot: uint32 = 0; family !== null && slot < family.count(); slot += 1) {
            const next = this.fitting(headers, type, this.bindings.overload(family, slot), fields, reports);
            if (reports.stopped()) {
                return null;
            }
            if (next === null) {
                continue;
            }
            const known: uint32 | null = best === null ? null : rowCount(best.inputs);
            const count = rowCount(next.inputs);
            if (known !== null && count <= known) {
                tie = tie || count === known;
            } else {
                best = move(next);
                tie = false;
            }
        }
        return tie ? null : move(best);
    }

    private fitting(
        headers: mut<Headers>,
        type: TypeId,
        id: DeclarationId,
        fields: List<DescribedField>,
        reports: mut<Reports>,
    ): Construction | null {
        const syntax = this.bindings.syntax();
        const node = this.bindings.definition(id);
        const form = syntax.production(node);
        const header = headers.at(id);
        const list = parameters(syntax, node);
        if (!is<Constructor>(form) || !is<CallableHeader>(header) || list === null) {
            return null;
        }
        const signature = headers.received(type, header.signature, this.asked.site, reports);
        if (signature === null) {
            return null;
        }
        let used = new PairIndex();
        let inputs = createList<DescribedInput>();
        for (let position: uint32 = 0; position < list.count; position += 1) {
            const input = headers.types().input(signature, position);
            const parameter = syntax.child(node, list.first + position);
            const data = syntax.production(parameter);
            if (!is<Parameter>(data) || input.access.mutable()) {
                return null;
            }
            const site = data.name.of(parameter);
            const name = hasParts(syntax, site) ? "" : spelling(syntax, site);
            let found: uint32 | null = null;
            for (let slot: uint32 = 0; slot < rowCount(fields); slot += 1) {
                const field: DescribedField = rowAt(fields, slot);
                if (field.name === name && field.type.same(input.type)) {
                    found = slot;
                }
            }
            if (found === null || used.insert(found, 0, 0) !== null) {
                return null;
            }
            appendRow(
                inputs,
                new DescribedInput(name, input.type, input.access.owned(), data.role.same(restParameter)),
            );
        }
        let missing = createList<DescribedField>();
        for (let slot: uint32 = 0; slot < rowCount(fields); slot += 1) {
            if (used.lookup(slot, 0) === null) {
                appendRow(missing, rowAt(fields, slot));
            }
        }
        return new Construction(move(inputs), move(missing));
    }

    private classOf(
        this: mut<TypeSearch>,
        headers: mut<Headers>,
        position: uint32,
        output: mut<Descriptions>,
        reports: mut<Reports>,
    ): boolean {
        const type = rowAt(this.visits, position).type;
        const owner: DeclarationId = headers.types().nominalOwner(type);
        const header = headers.at(owner);
        if (!is<ClassHeader>(header)) {
            throw new Error("Expected a class");
        }
        if (header.reference) {
            return this.refuse(
                headers,
                position,
                "It has an identity, and a copy of its data would be another object.",
                reports,
            );
        }
        if (header.rule !== null) {
            return this.refuse(
                headers,
                position,
                "It belongs to the platform, and nothing says what it contains.",
                reports,
            );
        }
        const count = this.bindings.fieldCount(owner);
        if (!reports.admitWork(chargeSpecialization, count, this.asked.site)) {
            return false;
        }
        const syntax = this.bindings.syntax();
        let fields = createList<DescribedField>();
        let inside = createList<Visit>();
        let hidden = false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const id = this.bindings.fieldAt(owner, slot);
            const form = syntax.production(this.bindings.definition(id));
            const field = headers.at(id);
            if (!is<FieldHeader>(field)) {
                throw new Error("Missing field header");
            }
            if (is<Field>(form) && form.restricted) {
                hidden = true;
                continue;
            }
            const content = headers.resolveComponent(this.bindings, type, id, this.asked.site, reports);
            if (content === null) {
                return false;
            }
            const name = spelling(syntax, this.bindings.nameNode(id));
            appendRow(fields, new DescribedField(name, content));
            appendRow(inside, new Visit(content, position, joined("field ", name), !field.access.value()));
        }
        appendRow(this.pending, new Turn(position, true));
        this.enter(inside);
        if (output.hasClass(type)) {
            return true;
        }
        const construction = this.construction(headers, type, fields, reports);
        if (reports.stopped()) {
            return false;
        }
        const flags = new ClassFlags(hidden, headers.dropHook(owner) !== null, headers.requiresFinish(owner));
        output.addClass(type, new DescribedClass(move(fields), move(construction), flags));
        return true;
    }

    // The first one is followed first.
    private enter(this: mut<TypeSearch>, inside: List<Visit>): void {
        for (let position = rowCount(inside); position > 0; position -= 1) {
            this.push(rowAt(inside, position - 1));
        }
    }

    // Of the members that no AST shows and that have no place in the order, the first one by its text.
    private foreign(headers: Headers, union: TypeId): TypeId | null {
        const types: borrow<Types> = headers.types();
        let least: TypeId | null = null;
        let text = "";
        for (let position: uint32 = 0; position < types.alternativeCount(union); position += 1) {
            const member = types.alternative(union, position);
            if (ranked(types.kind(member))) {
                continue;
            }
            const written = settledText(this.bindings, headers, member);
            if (least !== null && compareScalars(written, text) >= 0) {
                continue;
            }
            least = member;
            text = written;
        }
        return least;
    }

    private argument(headers: Headers, type: TypeId, position: uint32): string {
        return settledText(this.bindings, headers, headers.types().argument(type, position));
    }

    private unordered(headers: Headers, visit: uint32, pair: Unordered, reports: mut<Reports>): boolean {
        const left = settledText(this.bindings, headers, pair.left);
        const right = settledText(this.bindings, headers, pair.right);
        const argument = pair.argument;
        const named = argument !== null && headers.types().kind(pair.left).same(kindNominal);
        let text = createText();
        appendText(text, "Its members ");
        appendText(text, left);
        appendText(text, " and ");
        appendText(text, right);
        appendText(text, " have no order.");
        if (named && argument !== null) {
            appendText(text, " They differ in the type arguments ");
            appendText(text, this.argument(headers, pair.left, argument));
            appendText(text, " and ");
            appendText(text, this.argument(headers, pair.right, argument));
            appendText(text, ".");
        }
        return this.refuse(headers, visit, finishText(text), reports);
    }

    private unionOf(
        this: mut<TypeSearch>,
        headers: Headers,
        position: uint32,
        output: mut<Descriptions>,
        reports: mut<Reports>,
    ): boolean {
        const type = rowAt(this.visits, position).type;
        if (!reports.admitWork(chargeSpecialization, headers.types().alternativeCount(type), this.asked.site)) {
            return false;
        }
        const foreign = this.foreign(headers, type);
        if (foreign !== null) {
            this.push(new Visit(foreign, position, "member", false));
            return true;
        }
        if (!this.order.prepare(headers, type, reports)) {
            return false;
        }
        const pair = this.order.refused(type);
        if (pair !== null) {
            return this.unordered(headers, position, pair, reports);
        }
        let members = createList<TypeId>();
        let inside = createList<Visit>();
        for (let slot: uint32 = 0; slot < this.order.count(type); slot += 1) {
            const member = this.order.member(type, slot);
            appendRow(members, member);
            appendRow(inside, new Visit(member, position, "member", false));
        }
        this.enter(inside);
        if (!output.hasUnion(type)) {
            output.addUnion(type, new DescribedUnion(move(members), this.order.absent(type)));
        }
        return true;
    }

    private open(
        this: mut<TypeSearch>,
        headers: mut<Headers>,
        position: uint32,
        output: mut<Descriptions>,
        reports: mut<Reports>,
    ): boolean {
        const type = rowAt(this.visits, position).type;
        const kind = headers.types().kind(type);
        if (basic(kind)) {
            return true;
        }
        if (kind.same(kindUnion)) {
            return this.unionOf(headers, position, output, reports);
        }
        if (kind.same(kindNominal)) {
            return this.classOf(headers, position, output, reports);
        }
        const types: borrow<Types> = headers.types();
        let inside = createList<Visit>();
        if (kind.same(kindRecord)) {
            const count = types.argumentCount(type);
            if (!reports.admitWork(chargeSpecialization, count, this.asked.site)) {
                return false;
            }
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                appendRow(
                    inside,
                    new Visit(
                        types.argument(type, slot),
                        position,
                        joined("field ", types.fieldName(type, slot)),
                        false,
                    ),
                );
            }
        } else if (kind.same(kindRefined)) {
            if (!reports.admitWork(chargeSpecialization, 1, this.asked.site)) {
                return false;
            }
            appendRow(inside, new Visit(types.representation(type), position, "base", false));
        } else if (kind.same(kindList) || kind.same(kindArray)) {
            if (!reports.admitWork(chargeSpecialization, 1, this.asked.site)) {
                return false;
            }
            appendRow(inside, new Visit(types.argument(type, 0), position, "element", false));
        } else {
            return this.refuse(headers, position, reasonOf(kind), reports);
        }
        this.enter(inside);
        return true;
    }

    // Optional arguments are new roots. A refusal here cannot make a required field disappear.
    private argumentsOf(headers: Headers, output: mut<Descriptions>, pending: mut<IdList<TypeRow>>): void {
        for (let i: uint32 = 0; i < rowCount(this.visits); i += 1) {
            const type = rowAt(this.visits, i).type;
            if (output.shows(type)) {
                continue;
            }
            output.show(type);
            if (!headers.types().kind(type).same(kindNominal)) {
                continue;
            }
            for (let j: uint32 = 0; j < headers.types().argumentCount(type); j += 1) {
                pending.append(headers.types().argument(type, j));
            }
        }
    }

    follow(
        this: mut<TypeSearch>,
        headers: mut<Headers>,
        subject: TypeId,
        output: mut<Descriptions>,
        reports: mut<Reports>,
    ): boolean {
        if (!this.required(headers, subject, output, reports)) {
            return false;
        }
        let pending = new IdList<TypeRow>();
        this.argumentsOf(headers, output, pending);
        let tried = new PairIndex();
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (output.shows(type) || tried.insert(type.position, 0, 0) !== null) {
                continue;
            }
            if (!ranked(headers.types().kind(type))) {
                continue;
            }
            let search = new TypeSearch(this.bindings, this.asked);
            const trial = reports.beginTrial();
            const shown = search.required(headers, type, output, reports);
            const clear = reports.discardTrial(trial);
            if (reports.stopped()) {
                return false;
            }
            if (shown && clear) {
                search.argumentsOf(headers, output, pending);
            }
        }
        return true;
    }

    private required(
        this: mut<TypeSearch>,
        headers: mut<Headers>,
        subject: TypeId,
        output: mut<Descriptions>,
        reports: mut<Reports>,
    ): boolean {
        this.push(new Visit(subject, null, "", false));
        while (rowCount(this.pending) !== 0) {
            const turn = popRow(this.pending);
            const visit: Visit = rowAt(this.visits, turn.visit);
            if (turn.leaving) {
                const holds = this.holdsLoan(headers, visit.type, reports);
                if (holds === null) {
                    return false;
                }
                if (holds) {
                    return this.refuse(
                        headers,
                        turn.visit,
                        "It holds a loan, or something that can hold one, where nobody else can see it.",
                        reports,
                    );
                }
                continue;
            }
            if (visit.lent) {
                return this.refuse(headers, turn.visit, "It is a loan.", reports);
            }
            if (this.seen.insert(visit.type.position, 0, 0) !== null) {
                continue;
            }
            if (this.seen.count() > reports.mostInstances()) {
                return this.exceed(headers, turn.visit, reports);
            }
            if (!reports.admitWork(chargeSpecialization, 1, this.asked.site)) {
                return false;
            }
            if (!this.open(headers, turn.visit, output, reports)) {
                return false;
            }
        }
        return true;
    }
}
