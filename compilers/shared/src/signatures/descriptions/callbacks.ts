// Which functions a library gets through an input or the result of an operation, at any depth, and whether the contract permits them.
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { CallRule, RulesId } from "../../source/external.js";
import { categoryHandle, roleGpuAt, roleGpuLaunch } from "../../source/facts.js";
import type { Span } from "../../source/span.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import {
    kindApplication,
    kindCallable,
    kindInterface,
    kindNominal,
    kindRecord,
    kindSelf,
    kindUInt32,
    kindUnion,
    kindVariable,
    kindVoid,
    kindWildcard,
    produces,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { ResultMode } from "../../types/rows/origins.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type Headers, NativeLenders } from "../contracts/completed.js";
import { uniformField } from "../inputs/categories.js";
import { resultPlaces } from "../relations/places.js";
import { CallableHeader, ClassHeader, FieldHeader, type Place } from "../types/publication.js";

// Whether a value goes to the library or comes from it, and whether the one who has it can change it.
class Way implements ImplicitlyCopyable {
    readonly given: boolean;
    readonly changed: boolean;

    constructor(given: boolean, changed: boolean) {
        this.given = given;
        this.changed = changed;
    }

    code(): uint32 {
        const side: uint32 = this.given ? 1 : 0;
        const right: uint32 = this.changed ? 2 : 0;
        return side + right;
    }
    inside(): Way {
        return new Way(this.given, false);
    }
}

function wayOf(code: uint32): Way {
    return new Way(code === 1 || code === 3, code >= 2);
}

// A type that is reached. Its type parameters belong to the class at `owner`, or to the program if it is 0.
class Part implements ImplicitlyCopyable {
    readonly owner: uint32;
    readonly type: TypeId;
    readonly way: Way;

    constructor(owner: uint32, type: TypeId, way: Way) {
        this.owner = owner;
        this.type = type;
        this.way = way;
    }
}

// The declaration of a class in one direction, with the type parameters that its fields reach.
class Owner {
    readonly declaration: DeclarationId | null;
    seen: PairIndex;
    reached: PairIndex;
    users: List<Part>;

    constructor(declaration: DeclarationId | null) {
        this.declaration = declaration;
        this.seen = new PairIndex();
        this.reached = new PairIndex();
        this.users = createList<Part>();
    }
}

// The answer for one value.
class Callbacks {
    // The library can get a function.
    found: boolean;
    // A type parameter can still become one.
    open: boolean;
    // One of them has an input that it can change.
    private writes: boolean;
    // One of them can change what it has captured.
    private changes: boolean;
    // One of them is a method behind an interface value.
    private hidden: boolean;

    constructor() {
        this.found = false;
        this.open = false;
        this.writes = false;
        this.changes = false;
        this.hidden = false;
    }

    learn(this: mut<Callbacks>, way: Way): void {
        this.found = true;
        if (way.changed) {
            this.changes = true;
        }
    }
    lend(this: mut<Callbacks>): void {
        this.writes = true;
    }
    hide(this: mut<Callbacks>): void {
        this.found = true;
        this.hidden = true;
    }

    // Why the library cannot get them, or null.
    refusal(rule: CallRule): string | null {
        if (!this.found) {
            return null;
        }
        if (rule.refusal !== null || !rule.overlapping) {
            return rule.refusal;
        }
        if (this.changes) {
            return "a function that is given with `mut` and whose calls can overlap is not supported yet";
        }
        if (this.writes) {
            return "a function with a `mut` input whose calls can overlap is not supported yet";
        }
        return this.hidden
            ? "an interface value whose methods can be called while one of them runs is not supported yet"
            : null;
    }
}

// A value that goes to the library, and where that is written.
export class Value implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: ResultMode;
    readonly site: Span;

    constructor(type: TypeId, access: ResultMode, site: Span) {
        this.type = type;
        this.access = access;
        this.site = site;
    }
}

// Goes through everything that a value contains. The fields of a class are read once for each direction, whatever its type
// arguments are.
class Search {
    private known: PairIndex;
    private owners: List<Owner>;
    private pending: List<Part>;
    answer: Callbacks;
    // The work query follows only the contents of a result. A callable signature is not a contained value.
    private work: boolean | null;
    // Only the complete external source search collects hidden lenders.
    private lenders: NativeLenders | null;
    private output: TypeId | null;

    constructor() {
        this.known = new PairIndex();
        this.owners = createList<Owner>();
        this.pending = createList<Part>();
        this.answer = new Callbacks();
        this.work = null;
        this.output = null;
        this.lenders = null;
    }

    private add(this: mut<Search>, owner: uint32, type: TypeId, way: Way): void {
        let row = editRow(this.owners, owner);
        if (row.seen.insert(type.position, way.code(), 0) === null) {
            appendRow(this.pending, new Part(owner, type, way));
        }
    }

    // Who can change a place can also put a value into it, so it goes in both directions.
    private place(this: mut<Search>, owner: uint32, type: TypeId, given: boolean, access: ResultMode): void {
        this.add(owner, type, new Way(given, access.mutable()));
        if (access.mutable()) {
            this.add(owner, type, new Way(!given, true));
        }
    }

    private read(
        this: mut<Search>,
        headers: Headers,
        bindings: Bindings,
        declaration: DeclarationId,
        given: boolean,
    ): uint32 {
        const position = rowCount(this.owners);
        this.known.insert(declaration.position, new Way(given, false).code(), position);
        appendRow(this.owners, new Owner(declaration));
        for (let at: uint32 = 0; at < bindings.fieldCount(declaration); at += 1) {
            const field = headers.at(bindings.fieldAt(declaration, at));
            if (is<FieldHeader>(field)) {
                this.place(position, field.type, given, field.access);
            } else if (this.lenders !== null) {
                this.answer.open = true;
            }
        }
        return position;
    }

    private nominal(this: mut<Search>, headers: Headers, bindings: Bindings, part: Part): void {
        const types = headers.types();
        const declaration = types.nominalOwner(part.type);
        const header = headers.at(declaration);
        if (this.lenders !== null) {
            if (!is<ClassHeader>(header)) {
                this.answer.open = true;
                return;
            }
            if (header.rule !== null) {
                const output = this.output;
                this.record(declaration, output);
            }
        }
        // What is in a handle belongs to the library.
        const rule = is<ClassHeader>(header) ? header.rule : null;
        if (rule !== null && rule.category.same(categoryHandle)) {
            return;
        }
        const found = this.known.lookup(declaration.position, part.way.inside().code());
        const position = found ?? this.read(headers, bindings, declaration, part.way.given);
        let owner = editRow(this.owners, position);
        appendRow(owner.users, part);
        let next = createList<Part>();
        for (let at: uint32 = 0; at < owner.reached.count(); at += 1) {
            const input = types.argument(part.type, owner.reached.leftAt(at));
            appendRow(next, new Part(part.owner, input, wayOf(owner.reached.rightAt(at))));
        }
        while (rowCount(next) !== 0) {
            const input = popRow(next);
            this.add(input.owner, input.type, input.way);
        }
    }

    private variable(this: mut<Search>, headers: Headers, part: Part): void {
        const types = headers.types();
        const variable = types.variable(part.type);
        let owner = editRow(this.owners, part.owner);
        const declaration = owner.declaration;
        if (declaration === null || !declaration.same(variable.declaration)) {
            // A direct loan of the same parameter, such as the element of
            // a list, does not show a hidden lender inside the element.
            if (this.lenders !== null && !variable.asked) {
                const source = headers.at(variable.declaration);
                if (
                    is<CallableHeader>(source) &&
                    source.external !== null &&
                    types.resultType(source.signature).same(part.type) &&
                    !types.resultBinding(source.signature).access.value()
                ) {
                    return;
                }
            }
            if (this.lenders !== null || types.arbitrary(part.type)) {
                this.answer.open = true;
            }
            return;
        }
        if (owner.reached.insert(variable.position, part.way.code(), 0) !== null) {
            return;
        }
        for (let at: uint32 = 0; at < rowCount(rowAt(this.owners, part.owner).users); at += 1) {
            const user: Part = rowAt(rowAt(this.owners, part.owner).users, at);
            const input = types.argument(user.type, variable.position);
            this.add(user.owner, input, part.way);
        }
    }

    // What goes into a function comes from the other side.
    private callable(this: mut<Search>, types: Types, part: Part): void {
        const given = part.way.given;
        if (given) {
            this.answer.learn(part.way);
        }
        for (let slot: uint32 = 0; slot < types.parameterCount(part.type); slot += 1) {
            const access = types.parameterAccess(part.type, slot);
            const input = types.parameterType(part.type, slot);
            if (given && access.mutable()) {
                this.answer.lend();
            }
            this.place(part.owner, input, !given, access.local());
        }
        const lent = types.resultBinding(part.type).access;
        const result = types.resultType(part.type);
        this.place(part.owner, result, given, lent);
    }

    private visit(this: mut<Search>, headers: Headers, bindings: Bindings, part: Part): void {
        const types = headers.types();
        const type = part.type;
        const kind = types.kind(type);
        if (this.lenders !== null) {
            if (kind.same(kindInterface) || kind.same(kindWildcard)) {
                this.answer.open = true;
                return;
            }
            if (kind.same(kindCallable)) {
                return;
            }
        }
        if (this.work !== null) {
            if (produces(kind)) {
                this.work = true;
            }
            if (this.work || kind.same(kindCallable) || kind.same(kindInterface)) {
                return;
            }
        }
        if (kind.same(kindCallable)) {
            this.callable(types, part);
        } else if (kind.same(kindInterface)) {
            this.answer.hide();
        } else if (kind.same(kindNominal)) {
            this.nominal(headers, bindings, part);
        } else if (kind.same(kindVariable)) {
            this.variable(headers, part);
        } else if (kind.same(kindApplication) || kind.same(kindSelf) || kind.same(kindWildcard)) {
            this.answer.open = true;
        } else if (kind.same(kindUnion)) {
            for (let at: uint32 = 0; at < types.alternativeCount(type); at += 1) {
                const arm = types.alternative(type, at);
                this.add(part.owner, arm, part.way);
            }
        } else if (kind.same(kindRecord)) {
            for (let at: uint32 = 0; at < types.argumentCount(type); at += 1) {
                const field = types.argument(type, at);
                this.add(part.owner, field, part.way.inside());
            }
        } else if (kind.library()) {
            for (let at: uint32 = 0; at < types.argumentCount(type); at += 1) {
                const inner = types.argument(type, at);
                this.add(part.owner, inner, part.way.inside());
            }
        }
    }

    beginLenders(this: mut<Search>): void {
        this.lenders = new NativeLenders();
    }

    private record(this: mut<Search>, owner: DeclarationId | null, result: TypeId | null): void {
        let index: mut<NativeLenders | null> = this.lenders;
        if (index === null) {
            throw new Error("Expected the external source search");
        }
        index.add(owner, result);
    }

    // Read every origin, including the ones carried in an aggregate.
    // A free operation can lend its argument just as a method lends its receiver.
    sources(
        this: mut<Search>,
        bindings: Bindings,
        headers: Headers,
        id: DeclarationId,
        header: CallableHeader,
        reports: mut<Reports>,
    ): boolean {
        const contract = header.external;
        if (contract === null) {
            return true;
        }
        const site = bindings.syntax().span(bindings.definition(id));
        const types = headers.types();
        const owner = bindings.parent(id);
        const result = types.resultBinding(header.signature);
        const rules = headers.rules(contract);
        if (result.count() !== 0) {
            // Seen sets belong to one result. The same source can lend several different types.
            this.known = new PairIndex();
            this.owners = createList<Owner>();
            appendRow(this.owners, new Owner(null));
            this.output = types.resultType(header.signature);
        }
        if (!reports.admitWork(chargeHeaders, result.count() + rules.parameterCount(), site)) {
            return false;
        }
        for (let i: uint32 = 0; i < result.count(); i += 1) {
            const input = result.at(i).parameter;
            if (input !== null) {
                // Only a loan can make this input place a source. Carried origins
                // and retention remain independent of how the input was passed.
                if (!types.parameterAccess(header.signature, input).owned()) {
                    this.add(0, types.parameterType(header.signature, input), new Way(true, false));
                }
            } else {
                const output = this.output;
                this.record(owner, output);
            }
        }
        for (let i: uint32 = 0; i < rules.parameterCount(); i += 1) {
            if (rules.parameter(i).retained) {
                if (owner !== null) {
                    this.record(owner, null);
                }
                // This input can remain in a constructed owner. A returned element
                // is not itself a source just because the container kept its replacement.
                const output = types.resultType(header.signature);
                if (types.kind(output).same(kindNominal)) {
                    this.record(types.nominalOwner(output), null);
                }
                break;
            }
        }
        if (!this.run(headers, bindings, site, reports)) {
            return false;
        }
        if (this.answer.open) {
            const output = this.output;
            this.record(null, output);
            this.answer.open = false;
        }
        return true;
    }

    publishLenders(this: owned<Search>, headers: mut<Headers>): void {
        const index = move(this.lenders);
        this.lenders = null;
        if (index === null) {
            throw new Error("Expected the external source search");
        }
        headers.publishLenders(move(index));
    }

    resultWork(
        this: mut<Search>,
        headers: Headers,
        bindings: Bindings,
        result: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        this.work = false;
        appendRow(this.owners, new Owner(null));
        this.add(0, result, new Way(false, false));
        if (!this.run(headers, bindings, site, reports)) {
            return false;
        }
        return (this.work ?? false) || this.answer.open;
    }

    // Starts at a value that goes to the operation. False if the work is refused.
    input(this: mut<Search>, headers: Headers, bindings: Bindings, value: Value, reports: mut<Reports>): boolean {
        appendRow(this.owners, new Owner(null));
        this.place(0, value.type, true, value.access);
        return this.run(headers, bindings, value.site, reports);
    }

    // Starts at a part of the result that the text does not open.
    rest(
        this: mut<Search>,
        headers: Headers,
        bindings: Bindings,
        part: Place,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        appendRow(this.owners, new Owner(null));
        this.add(0, part.type, new Way(part.given, part.given));
        return this.run(headers, bindings, site, reports);
    }

    private run(this: mut<Search>, headers: Headers, bindings: Bindings, site: Span, reports: mut<Reports>): boolean {
        while (rowCount(this.pending) !== 0 && !(this.work ?? false)) {
            const part = popRow(this.pending);
            if (!reports.admitWork(chargeHeaders, 1, site)) {
                return false;
            }
            this.visit(headers, bindings, part);
        }
        return true;
    }
}

// A still open field may supply work when the operation is applied.
export function carriesWork(
    bindings: Bindings,
    headers: Headers,
    result: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    let search = new Search();
    return search.resultWork(headers, bindings, result, site, reports);
}

// The declaration fixes what crosses. Program search proves which bodies and captures actually cross.
function foreignRefusal(bindings: Bindings, headers: Headers, value: Value, reports: mut<Reports>): string | null {
    const types = headers.types();
    const signature = value.type;
    if (!value.access.value() || !types.kind(signature).same(kindCallable)) {
        return "a call on another thread requires an owned function as the input itself";
    }
    for (let i: uint32 = 0; i < types.parameterCount(signature); i += 1) {
        if (
            !types.parameterAccess(signature, i).owned() ||
            !headers.sendable(bindings.syntax(), types.parameterType(signature, i), reports, value.site)
        ) {
            return "a function called on another thread requires owned Send inputs";
        }
    }
    const result = types.resultType(signature);
    if (
        !types.resultBinding(signature).access.value() ||
        (!types.kind(result).same(kindVoid) && !headers.sendable(bindings.syntax(), result, reports, value.site))
    ) {
        return "a function called on another thread requires an owned Send result or void";
    }
    return null;
}

// Why the operation cannot get the functions that it can get through an input with this type, or null.
export function refusedInput(
    bindings: Bindings,
    headers: Headers,
    value: Value,
    rule: CallRule,
    reports: mut<Reports>,
): string | null {
    if (rule.foreign) {
        return foreignRefusal(bindings, headers, value, reports);
    }
    let search = new Search();
    return search.input(headers, bindings, value, reports) ? search.answer.refusal(rule) : null;
}

// The same for a part of the result that has no number.
export function refusedRest(
    bindings: Bindings,
    headers: Headers,
    part: Place,
    site: Span,
    reports: mut<Reports>,
): string | null {
    let search = new Search();
    if (!search.rest(headers, bindings, part, site, reports) || !search.answer.found) {
        return null;
    }
    return "its result can take a function through a type parameter, a class or an interface, and no place says how it is called";
}

// The input is a function itself, and does not only contain one.
function direct(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindUnion)) {
        return types.kind(type).same(kindCallable);
    }
    for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
        if (types.kind(types.alternative(type, arm)).same(kindCallable)) {
            return true;
        }
    }
    return false;
}

// Whether what is stated about the functions of one value fits its type.
function fits(types: Types, value: Value, rule: CallRule, answer: Callbacks): boolean {
    if (!rule.stated) {
        return true;
    }
    if (!answer.found && !answer.open) {
        return false;
    }
    if (!rule.overlapping || !value.access.mutable()) {
        return true;
    }
    return !direct(types, value.type);
}

// The declaration that is checked. The first reason stands for the whole operation.
class Check {
    private readonly site: Span;
    private readonly contract: RulesId;
    reason: string | null;

    constructor(site: Span, contract: RulesId) {
        this.site = site;
        this.contract = contract;
        this.reason = null;
    }

    // One value that the operation gets. False if the work is refused or no finding is taken any more.
    private value(
        this: mut<Check>,
        bindings: Bindings,
        headers: Headers,
        value: Value,
        rule: CallRule,
        reports: mut<Reports>,
    ): boolean {
        let search = new Search();
        if (!search.input(headers, bindings, value, reports)) {
            return false;
        }
        if (
            !fits(headers.types(), value, rule, search.answer) &&
            !reports.report(Finding.plain(issueEXTERNAL02, value.site, this.site))
        ) {
            return false;
        }
        this.reason =
            this.reason ??
            (rule.foreign ? foreignRefusal(bindings, headers, value, reports) : search.answer.refusal(rule));
        return true;
    }

    inputs(
        this: mut<Check>,
        bindings: Bindings,
        headers: Headers,
        declaration: DeclarationId,
        signature: TypeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const node = bindings.definition(declaration);
        const list = parameters(syntax, node);
        if (list === null) {
            throw new Error("Expected external routine");
        }
        const types = headers.types();
        const rules = headers.rules(this.contract);
        for (let slot: uint32 = 0; slot < rules.parameterCount(); slot += 1) {
            const site = syntax.span(syntax.child(node, list.first + slot));
            const value = new Value(
                types.parameterType(signature, slot),
                types.parameterAccess(signature, slot).local(),
                site,
            );
            if (!this.value(bindings, headers, value, rules.parameter(slot).calls, reports)) {
                return false;
            }
        }
        return true;
    }

    // The statements belong to places that exist, and only an owned function can be called later.
    result(this: mut<Check>, bindings: Bindings, headers: Headers, site: Span, reports: mut<Reports>): boolean {
        const rules = headers.rules(this.contract);
        let numbered: uint32 = 0;
        for (let index: uint32 = 0; index < headers.placeCount(this.contract); index += 1) {
            const place = headers.place(this.contract, index);
            const number = place.number;
            if (number === null) {
                if (rules.effects.noResultCalls) {
                    continue;
                }
                this.reason = this.reason ?? refusedRest(bindings, headers, place, this.site, reports);
                if (reports.stopped()) {
                    return false;
                }
                continue;
            }
            numbered += 1;
            const rule = rules.inputs.place(number);
            if (rules.effects.noResultCalls && !rule.stated) {
                continue;
            }
            if (
                rule.stated &&
                rule.later &&
                !place.access.value() &&
                !reports.report(Finding.plain(issueEXTERNAL02, site, this.site))
            ) {
                return false;
            }
            if (!this.value(bindings, headers, new Value(place.type, place.access, site), rule, reports)) {
                return false;
            }
        }
        for (let index: uint32 = 0; index < rules.inputs.placeCount(); index += 1) {
            if (rules.inputs.placeAt(index).number < numbered) {
                continue;
            }
            return reports.report(Finding.plain(issueEXTERNAL02, site, this.site));
        }
        return true;
    }
}

// GPU positions and their grids are checked after all field headers have been collected.
class Component implements ImplicitlyCopyable {
    readonly name: string;
    readonly uniform: boolean;

    constructor(name: owned<string>, uniform: boolean) {
        this.name = name;
        this.uniform = uniform;
    }
}

function component(
    bindings: Bindings,
    headers: Headers,
    type: TypeId,
    index: uint32,
    expected: Component,
): TypeId | null {
    if (!headers.types().kind(type).same(kindNominal)) {
        return null;
    }
    const owner = headers.types().nominalOwner(type);
    if (index >= bindings.fieldCount(owner)) {
        return null;
    }
    const field = bindings.fieldAt(owner, index);
    const row = headers.at(field);
    if (!is<FieldHeader>(row) || row.restricted || !row.frozen || !row.access.value()) {
        return null;
    }
    const syntax = bindings.syntax();
    if (
        spelling(syntax, bindings.nameNode(field)) !== expected.name ||
        uniformField(syntax, bindings.definition(field)) !== expected.uniform
    ) {
        return null;
    }
    return row.type;
}

function shape(bindings: Bindings, types: Types, type: TypeId, fields: uint32): boolean {
    return (
        types.kind(type).same(kindNominal) &&
        types.argumentCount(type) === 0 &&
        bindings.fieldCount(types.nominalOwner(type)) === fields
    );
}

function coordinate(bindings: Bindings, headers: Headers, type: TypeId, index: uint32, expected: Component): boolean {
    const value = component(bindings, headers, type, index, expected);
    return value !== null && headers.types().kind(value).same(kindUInt32);
}

function positionLayout(bindings: Bindings, headers: Headers, type: TypeId): boolean {
    const global = component(bindings, headers, type, 1, new Component("global", false));
    const group = component(bindings, headers, type, 2, new Component("group", true));
    const thread = component(bindings, headers, type, 3, new Component("thread", false));
    const grid = component(bindings, headers, type, 4, new Component("grid", true));
    const wave = component(bindings, headers, type, 5, new Component("wave", false));
    if (global === null || group === null || thread === null || grid === null || wave === null) {
        return false;
    }
    const types = headers.types();
    if (
        !coordinate(bindings, headers, type, 0, new Component("index", false)) ||
        !global.same(group) ||
        !thread.same(group) ||
        !shape(bindings, types, global, 3) ||
        !shape(bindings, types, grid, 2) ||
        !shape(bindings, types, wave, 3)
    ) {
        return false;
    }
    const groups = component(bindings, headers, grid, 0, new Component("groups", false));
    const threads = component(bindings, headers, grid, 1, new Component("threads", false));
    const waveHeader = headers.at(types.nominalOwner(wave));
    if (!is<ClassHeader>(waveHeader) || waveHeader.rule === null || waveHeader.rule.device === null) {
        return false;
    }
    return (
        groups !== null &&
        groups.same(global) &&
        threads !== null &&
        threads.same(global) &&
        types.bounds.plainClass(types.nominalOwner(global)) &&
        types.bounds.plainClass(types.nominalOwner(grid)) &&
        coordinate(bindings, headers, global, 0, new Component("x", false)) &&
        coordinate(bindings, headers, global, 1, new Component("y", false)) &&
        coordinate(bindings, headers, global, 2, new Component("z", false)) &&
        coordinate(bindings, headers, wave, 0, new Component("lane", false)) &&
        coordinate(bindings, headers, wave, 1, new Component("size", true)) &&
        coordinate(bindings, headers, wave, 2, new Component("index", false))
    );
}

function launchGrid(bindings: Bindings, headers: Headers, signature: TypeId): boolean {
    const types = headers.types();
    const kernel = types.parameterType(signature, 2);
    const position = types.parameterType(kernel, 0);
    const grid = component(bindings, headers, position, 4, new Component("grid", true));
    return grid !== null && grid.same(types.parameterType(signature, 1));
}

// Every declaration without a body, once all classes have their fields. False if the work is refused.
export function checkCallbacks(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    let lenders = new Search();
    lenders.beginLenders();
    const syntax = bindings.syntax();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const header = headers.at(id);
        if (
            is<ClassHeader>(header) &&
            header.rule !== null &&
            roleGpuAt.same(header.rule.runtime) &&
            !positionLayout(bindings, headers, header.type) &&
            !reports.report(Finding.plain(issueEXTERNAL02, syntax.span(bindings.definition(id)), null))
        ) {
            return false;
        }
        const contract = is<CallableHeader>(header) ? header.external : null;
        if (contract === null || !is<CallableHeader>(header)) {
            continue;
        }
        if (!lenders.sources(bindings, headers, id, header, reports)) {
            return false;
        }
        const places = resultPlaces(bindings, headers, id, header.signature, reports);
        if (places === null) {
            return false;
        }
        headers.split(contract, move(places));
        const node = bindings.definition(id);
        const form = syntax.production(node);
        const result = is<Routine>(form) ? form.written().of(node) : node;
        let check = new Check(syntax.span(node), contract);
        if (
            !check.inputs(bindings, headers, id, header.signature, reports) ||
            !check.result(bindings, headers, syntax.span(result), reports)
        ) {
            return false;
        }
        const site = syntax.span(result);
        const work = carriesWork(bindings, headers, headers.types().resultType(header.signature), site, reports);
        if (reports.stopped()) {
            return false;
        }
        const effects = headers.rules(contract).effects;
        if (
            roleGpuLaunch.same(effects.runtime) &&
            !launchGrid(bindings, headers, header.signature) &&
            !reports.report(Finding.plain(issueEXTERNAL02, site, syntax.span(node)))
        ) {
            return false;
        }
        if (!work && effects.statedWork && !reports.report(Finding.plain(issueEXTERNAL02, site, syntax.span(node)))) {
            return false;
        }
        const reason = effects.unsupported ?? check.reason;
        if (
            (effects.unsupported === null && reason !== null) ||
            (!work && (effects.executionMayFail || effects.closeMayFail))
        ) {
            headers.completeRules(contract, effects.applied(effects.ends, reason, work));
        }
    }
    move(lenders).publishLenders(headers);
    return true;
}
