// Which functions a library gets through an input of an operation, at any depth, and whether the contract permits them.
import { PairIndex } from "../base/pair-index.js";
import { issueEXTERNAL02 } from "../diagnostics/codes.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { parameters } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { CallRule, ExternalRules, RulesId } from "../source/external.js";
import { categoryHandle } from "../source/facts.js";
import type { Span } from "../source/span.js";
import { kindApplication, kindCallable, kindInterface, kindMutex, kindNominal, kindSelf, kindUnion, kindVariable,
    kindWildcard } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import type { ResultMode } from "../types/origins.js";
import type { TypeId } from "../types/type-rows.js";
import type { Headers } from "./completed.js";
import { CallableHeader, ClassHeader, FieldHeader } from "./publication.js";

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
    inside(): Way { return new Way(this.given, false); }
}

function wayOf(code: uint32): Way { return new Way(code === 1 || code === 3, code >= 2); }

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

// The answer for one input.
export class Callbacks {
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
        if (way.changed) this.changes = true;
    }
    lend(this: mut<Callbacks>): void { this.writes = true; }
    hide(this: mut<Callbacks>): void {
        this.found = true;
        this.hidden = true;
    }

    // Why the library cannot get them, or null.
    refusal(rule: CallRule): string | null {
        if (!this.found) return null;
        if (rule.refusal !== null || !rule.overlapping) return rule.refusal;
        if (this.changes) return "a function that is given with `mut` and whose calls can overlap is not supported yet";
        if (this.writes) return "a function with a `mut` input whose calls can overlap is not supported yet";
        return this.hidden ? "an interface value whose methods can be called while one of them runs is not supported yet" : null;
    }
}

// An external operation with the types of one use, and the place of that use.
export class Use implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly site: Span;

    constructor(signature: TypeId, site: Span) {
        this.signature = signature;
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

    constructor() {
        this.known = new PairIndex();
        this.owners = createList<Owner>();
        this.pending = createList<Part>();
        this.answer = new Callbacks();
    }

    private add(this: mut<Search>, owner: uint32, type: TypeId, way: Way): void {
        let row = editRow(this.owners, owner);
        if (row.seen.insert(type.position, way.code(), 0) === null) appendRow(this.pending, new Part(owner, type, way));
    }

    // Who can change a place can also put a value into it, so it goes in both directions.
    private place(this: mut<Search>, owner: uint32, type: TypeId, given: boolean, access: ResultMode): void {
        this.add(owner, type, new Way(given, access.mutable()));
        if (access.mutable()) this.add(owner, type, new Way(!given, true));
    }

    private read(this: mut<Search>, headers: Headers, bindings: Bindings, declaration: DeclarationId, given: boolean): uint32 {
        const position = rowCount(this.owners);
        this.known.insert(declaration.position, new Way(given, false).code(), position);
        appendRow(this.owners, new Owner(declaration));
        for (let at: uint32 = 0; at < bindings.fieldCount(declaration); at += 1) {
            const field = headers.at(bindings.fieldAt(declaration, at));
            if (is<FieldHeader>(field)) this.place(position, field.type, given, field.access);
        }
        return position;
    }

    private nominal(this: mut<Search>, headers: Headers, bindings: Bindings, part: Part): void {
        const types = headers.types();
        const declaration = types.nominalOwner(part.type);
        const header = headers.at(declaration);
        // What is in a handle belongs to the library.
        const rule = is<ClassHeader>(header) ? header.rule : null;
        if (rule !== null && rule.category.same(categoryHandle)) return;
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

    private variable(this: mut<Search>, types: Types, part: Part): void {
        const variable = types.variable(part.type);
        let owner = editRow(this.owners, part.owner);
        const declaration = owner.declaration;
        if (declaration === null || !declaration.same(variable.declaration)) {
            this.answer.open = true;
            return;
        }
        if (owner.reached.insert(variable.position, part.way.code(), 0) !== null) return;
        for (let at: uint32 = 0; at < rowCount(rowAt(this.owners, part.owner).users); at += 1) {
            const user: Part = rowAt(rowAt(this.owners, part.owner).users, at);
            const input = types.argument(user.type, variable.position);
            this.add(user.owner, input, part.way);
        }
    }

    // What goes into a function comes from the other side.
    private callable(this: mut<Search>, types: Types, part: Part): void {
        const given = part.way.given;
        if (given) this.answer.learn(part.way);
        for (let slot: uint32 = 0; slot < types.parameterCount(part.type); slot += 1) {
            const access = types.parameterAccess(part.type, slot);
            const input = types.parameterType(part.type, slot);
            if (given && access.mutable()) this.answer.lend();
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
        if (kind.same(kindCallable)) this.callable(types, part);
        else if (kind.same(kindInterface)) this.answer.hide();
        else if (kind.same(kindNominal)) this.nominal(headers, bindings, part);
        else if (kind.same(kindVariable)) this.variable(types, part);
        else if (kind.same(kindApplication) || kind.same(kindSelf) || kind.same(kindWildcard)) this.answer.open = true;
        else if (kind.same(kindUnion)) {
            for (let at: uint32 = 0; at < types.alternativeCount(type); at += 1) {
                const arm = types.alternative(type, at);
                this.add(part.owner, arm, part.way);
            }
        } else if (kind.library()) {
            for (let at: uint32 = 0; at < types.argumentCount(type); at += 1) {
                const inner = types.argument(type, at);
                this.add(part.owner, inner, part.way.inside());
                if (kind.same(kindMutex)) this.add(part.owner, inner, new Way(!part.way.given, false));
            }
        }
    }

    // Starts at one input of the operation. False if the work is refused.
    run(this: mut<Search>, headers: Headers, bindings: Bindings, use: Use, slot: uint32, reports: mut<Reports>): boolean {
        const types = headers.types();
        const type = types.parameterType(use.signature, slot);
        const access = types.parameterAccess(use.signature, slot).local();
        appendRow(this.owners, new Owner(null));
        this.place(0, type, true, access);
        while (rowCount(this.pending) !== 0) {
            const part = popRow(this.pending);
            if (!reports.admitWork(chargeHeaders, 1, use.site)) return false;
            this.visit(headers, bindings, part);
        }
        return true;
    }
}

// Why the operation cannot get the functions that it can get with these types, or null.
export function refusedCallback(bindings: Bindings, headers: Headers, rules: ExternalRules, use: Use, reports: mut<Reports>): string | null {
    for (let slot: uint32 = 0; slot < rules.parameterCount(); slot += 1) {
        let search = new Search();
        if (!search.run(headers, bindings, use, slot, reports)) return null;
        const reason = search.answer.refusal(rules.parameter(slot).calls);
        if (reason !== null) return reason;
    }
    return null;
}

// The input is a function itself, and does not only contain one.
function direct(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindUnion)) return types.kind(type).same(kindCallable);
    for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
        if (types.kind(types.alternative(type, arm)).same(kindCallable)) return true;
    }
    return false;
}

// Whether what is stated about the functions of one input fits its type.
function fits(types: Types, signature: TypeId, slot: uint32, rule: CallRule, answer: Callbacks): boolean {
    if (!rule.stated) return true;
    if (!answer.found && !answer.open) return false;
    if (!rule.overlapping || rule.refusal !== null || !types.parameterAccess(signature, slot).mutable()) return true;
    return !direct(types, types.parameterType(signature, slot));
}

// The first reason, or null if the operation can be used. A statement that does not fit is a finding.
function check(bindings: Bindings, headers: Headers, declaration: DeclarationId, contract: RulesId, reports: mut<Reports>): string | null {
    const syntax = bindings.syntax();
    const node = bindings.definition(declaration);
    const header = headers.at(declaration);
    const list = parameters(syntax, node);
    if (list === null || !is<CallableHeader>(header)) throw new Error("Expected external routine");
    const rules = headers.rules(contract);
    const use = new Use(header.signature, syntax.span(node));
    let reason: string | null = null;
    for (let slot: uint32 = 0; slot < rules.parameterCount(); slot += 1) {
        let search = new Search();
        if (!search.run(headers, bindings, use, slot, reports)) return null;
        const rule = rules.parameter(slot).calls;
        if (!fits(headers.types(), use.signature, slot, rule, search.answer)) {
            const parameter = syntax.child(node, list.first + slot);
            if (!reports.report(Finding.plain(issueEXTERNAL02, syntax.span(parameter), use.site))) return null;
        }
        reason = reason ?? search.answer.refusal(rule);
    }
    return reason;
}

// Every declaration without a body, once all classes have their fields. False if the work is refused.
export function checkCallbacks(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const header = headers.at(id);
        const slot = is<CallableHeader>(header) ? header.external : null;
        if (slot === null) continue;
        const reason = check(bindings, headers, id, slot, reports);
        if (reports.stopped()) return false;
        if (reason !== null && headers.rules(slot).effects.unsupported === null) headers.refuse(slot, reason);
    }
    return true;
}
