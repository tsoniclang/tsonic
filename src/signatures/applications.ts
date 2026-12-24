import { type TypeId, type TypeList, type TypeRow, Variable } from "../types/type-rows.js";
import { ClaimSearch, type Contracts } from "./contracts.js";
import { type borrow, Error, type ImplicitlyCopyable, move, type mut, type uint32 } from "../platform/core.js";
import { typeParameters } from "../names/inputs.js";
import { explicitCopy, implicitCopy, supportsCopy } from "../types/relations.js";
import { IdList } from "../base/id-list.js";
import { chargeConformance } from "../diagnostics/dimensions.js";
import { issueBOUND01 } from "../diagnostics/codes.js";
import { kindNominal, kindVariable, kindVoid, kindWildcard } from "../types/domains.js";
import { sendable, shareable, type TransferCapability } from "../names/standard.js";
import { ThreadBounds, ThreadClaim } from "./threads.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { appendRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import { type Environment } from "../types/environments.js";
import type { Types } from "../types/formation.js";
import type { NumberSet } from "../types/open-numbers.js";
import { inputPosition } from "../types/requirements.js";
import type { SignatureFormation } from "./annotations.js";
import type { Application } from "./kinds.js";

function permitsThread(bounds: ThreadBounds, bound: Variable, claim: ThreadClaim,
    claims: mut<List<ThreadClaim>>, reports: mut<Reports>): boolean {
    if (!bounds.types.bounds.threadBound(bound.declaration, bound.position, claim.capability)) return true;
    if (!bounds.supports(claim, reports)) return false;
    appendRow(claims, claim);
    return true;
}

export class ThreadInput implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly site: Span;

    constructor(type: TypeId, site: Span) {
        this.type = type;
        this.site = site;
    }
}

// Whether the type can take the place of this type parameter. What follows from it is added to the claims.
export function permitsThreads(bounds: ThreadBounds, parameter: Variable, input: ThreadInput, claims: mut<List<ThreadClaim>>,
    reports: mut<Reports>): boolean {
    return permitsThread(bounds, parameter, new ThreadClaim(input.site, input.type, sendable), claims, reports)
        && permitsThread(bounds, parameter, new ThreadClaim(input.site, input.type, shareable), claims, reports);
}

// Whether each value of the type is of one of the numeric types in the bound. A union of them is no member.
export function permitsNumbers(types: Types, set: NumberSet | null, actual: TypeId): boolean {
    if (set === null) return true;
    const given = types.numbers(actual);
    return given !== null && set.contains(given);
}

export function permitsTransfer(types: Types, transfer: TransferCapability | null, actual: TypeId,
    reports: mut<Reports>, site: Span): boolean {
    if (transfer === null) return true;
    if (types.kind(actual).same(kindVoid)) return false;
    return transfer.moveOnly() || supportsCopy(types, actual, transfer.implicit() ? implicitCopy : explicitCopy, reports, site);
}

// The arguments of an application with the defaults behind them. Null if one has a finding. The parameters before a default are open.
export function actualsOf(syntax: Syntax, application: Application, types: mut<Types>, formation: mut<SignatureFormation>,
    reports: mut<Reports>): TypeList | null {
    const owner = application.owner;
    let actuals = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < application.first(); slot += 1) actuals.append(types.parameter(owner, slot));
    for (let slot = application.first(); slot < application.last(syntax); slot += 1) {
        const actual = formation.annotations.get(application.site(syntax, slot));
        if (actual === null) return null;
        actuals.append(actual);
    }
    return formation.substitutions.complete(types, owner, actuals, reports, syntax.span(application.target)) ? move(actuals) : null;
}

export class Applications {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly claims: borrow<Contracts, claims>;
    private found: mut<List<ThreadClaim>, found>;

    constructor(syntax: Syntax, claims: Contracts, found: mut<List<ThreadClaim>>) {
        this.syntax = syntax;
        this.claims = claims;
        this.found = found;
    }

    // The applications from this one on.
    check(this: mut<Applications>, types: mut<Types>, formation: mut<SignatureFormation>, first: uint32,
        reports: mut<Reports>): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        const claims: borrow<Contracts> = this.claims;
        const total = rowCount(formation.work().kinds.applications);
        for (let index = first; index < total; index += 1) {
            const application: Application = rowAt(formation.work().kinds.applications, index);
            const target = application.target;
            const owner = application.owner;
            const parameters = typeParameters(syntax, syntax.definition(owner.position));
            if (parameters === null) throw new Error("Missing constrained binder");
            const count = application.last(syntax);
            if (!reports.admitWork(chargeConformance, count, syntax.span(target))) return false;
            const actuals = actualsOf(syntax, application, types, formation, reports);
            if (actuals === null) continue;
            let context: Environment | null = null;
            for (let slot = application.first(); slot < count; slot += 1) {
                const transfer = types.bounds.transferBound(owner, slot);
                const group = claims.groupIndex(types.parameter(owner, slot));
                const numbers = types.bounds.numbers(owner, slot);
                if (transfer === null && group === null && !types.bounds.threadConstrained(owner, slot)) continue;
                const binder = syntax.child(parameters, slot);
                const site = syntax.span(application.site(syntax, slot));
                const actual = actuals.at(slot);
                if (types.kind(actual).same(kindWildcard)) continue;
                if (types.kind(actual).same(kindVariable)) formation.substitutions.requirements().value(types, actual, inputPosition, reports, site);
                const bounds = new ThreadBounds(syntax, types, formation.annotations);
                const input = new ThreadInput(actual, site);
                if (types.kind(actual).same(kindVoid) || !permitsNumbers(types, numbers, actual)
                    || !permitsThreads(bounds, new Variable(owner, slot, false), input, this.found, reports)
                    || !permitsTransfer(types, transfer, actual, reports, site)) {
                    if (reports.stopped() || !reports.report(Finding.plain(issueBOUND01, site, syntax.span(binder)))) return false;
                    continue;
                }
                if (group === null) continue;
                const required = claims.group(group);
                if (context === null) {
                    context = formation.substitutions.bind(types, owner, actuals, reports, syntax.span(target));
                    if (reports.stopped()) return false;
                    if (context === null) break;
                }
                const receiver = types.kind(actual).same(kindNominal)
                    ? formation.annotations.get(syntax.definition(types.nominalOwner(actual).position)) : actual;
                if (receiver === null) throw new Error("Missing receiver declaration");
                for (let position: uint32 = 0; position < required.count(); position += 1) {
                    if (!reports.admitWork(chargeConformance, 1, site)) return false;
                    const bound = claims.inGroup(required, position);
                    let search = new ClaimSearch(types, formation.substitutions, claims, reports, site);
                    if (search.find(receiver, actual, bound, null, context) === null) {
                        if (reports.stopped() || !reports.report(Finding.plain(issueBOUND01, site, syntax.span(bound.head)))) return false;
                    }
                }
            }
        }
        return true;
    }
}
