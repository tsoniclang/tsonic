import {
    Error,
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { CallableHeader, type Declarations, MemberEvidence } from "../types/publication.js";
import { Id } from "../../base/identity/id.js";
import { definitionName, type Declaration, type DeclarationId } from "../../names/declarations/declaration.js";
import { routineMethod } from "../../syntax/tokens/declaration-roles.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { takesRest, typeParameterCount } from "../../names/bindings/inputs.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { issueAST05, issueEXTERNAL02, issueIMPL01, issueIMPL02 } from "../../diagnostics/codes.js";
import { kindNominal } from "../../types/domains/domains.js";
import { grantsTransfer } from "../../types/relations/relations.js";
import { sendable, shareable } from "../../names/declarations/standard.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { TypeBounds } from "../../types/formation/bounds.js";
import { type TypeId, type TypeRow, Variable } from "../../types/rows/type-rows.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import type { ValueRequirements } from "../../types/relations/requirements.js";
import type { Syntax } from "../../syntax/tree/tree.js";

import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import { ClaimSearch, type Contract, type Contracts } from "./contracts.js";

const quotedMember =
    "A method with an ast parameter cannot be the member of an interface. Each call gives it another body.";

class MethodPair {
    readonly required: DeclarationId;
    readonly candidate: DeclarationId;

    constructor(required: DeclarationId, candidate: DeclarationId) {
        this.required = required;
        this.candidate = candidate;
    }
}

export class Conformance {
    evidence: MemberEvidence;
    private methods: List<MethodPair>;
    // The members with a finding. They are not looked at again.
    private refused: PairIndex;
    private checked: uint32;

    constructor() {
        this.evidence = new MemberEvidence();
        this.methods = createList<MethodPair>();
        this.refused = new PairIndex();
        this.checked = 0;
    }

    answered(head: NodeId, required: DeclarationId, concrete: boolean): boolean {
        if (this.refused.lookup(head.position, required.position) !== null) {
            return true;
        }
        return concrete
            ? this.evidence.implementation(head, required) !== null
            : this.evidence.requirement(head, required) !== null;
    }

    finished(): borrow<MemberEvidence> {
        if (rowCount(this.methods) !== this.checked) {
            throw new Error("Incomplete method conformance");
        }
        return this.evidence;
    }

    refuse(
        this: mut<Conformance>,
        head: NodeId,
        required: DeclarationId,
        finding: owned<Finding>,
        reports: mut<Reports>,
    ): boolean {
        this.refused.insert(head.position, required.position, 0);
        return !reports.stopped() && reports.report(move(finding));
    }

    implement(
        this: mut<Conformance>,
        head: NodeId,
        required: DeclarationId,
        candidate: DeclarationId,
        generic: boolean,
    ): void {
        this.evidence.implement(head, required, candidate);
        if (generic) {
            appendRow(this.methods, new MethodPair(required, candidate));
        }
    }

    checkDomains(
        this: mut<Conformance>,
        syntax: Syntax,
        types: mut<Types>,
        values: ValueRequirements,
        contracts: Contracts,
        reports: mut<Reports>,
    ): boolean {
        if (!this.domains(syntax, types, values, contracts, reports)) {
            return false;
        }
        this.checked = rowCount(this.methods);
        return true;
    }

    domains(
        syntax: Syntax,
        types: mut<Types>,
        values: ValueRequirements,
        contracts: Contracts,
        reports: mut<Reports>,
    ): boolean {
        for (let index: uint32 = 0; index < rowCount(this.methods); index += 1) {
            const pair = rowAt(this.methods, index);
            const definition = syntax.definition(pair.required.position);
            const count = typeParameterCount(syntax, definition);
            const site = syntax.span(definitionName(syntax, syntax.definition(pair.candidate.position)));
            if (!reports.admitWork(chargeConformance, count, site)) {
                return false;
            }
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                if (
                    values.get(pair.candidate, slot) === null ||
                    values.get(pair.required, slot) !== null ||
                    types.bounds.shape(pair.required, slot) !== null ||
                    types.bounds.plainBound(pair.required, slot) ||
                    types.bounds.nonNullBound(pair.required, slot) ||
                    types.bounds.transferBound(pair.required, slot) !== null ||
                    types.bounds.threadBound(pair.required, slot, shareable) ||
                    contracts.groupIndex(types.parameter(pair.required, slot)) !== null
                ) {
                    continue;
                }
                if (
                    !reports.report(Finding.plain(issueIMPL02, site, syntax.span(definitionName(syntax, definition))))
                ) {
                    return false;
                }
                break;
            }
        }
        return true;
    }
}

class MemberMatch implements ImplicitlyCopyable {
    readonly required: DeclarationId;
    readonly candidate: DeclarationId;
    readonly signature: TypeId;

    constructor(required: DeclarationId, candidate: DeclarationId, signature: TypeId) {
        this.required = required;
        this.candidate = candidate;
        this.signature = signature;
    }
}

// Whether the first record type has all fields of the second one.
function includesFields(types: Types, whole: TypeId, part: TypeId): boolean {
    for (let position: uint32 = 0; position < types.argumentCount(part); position += 1) {
        const found = types.fieldPosition(whole, types.fieldName(part, position));
        if (found === null || !types.argument(whole, found).same(types.argument(part, position))) {
            return false;
        }
    }
    return true;
}

// Whether the capabilities and the numeric types in the bounds of the first parameter include those of the second one.
function grants(bounds: TypeBounds, given: Variable, asked: Variable): boolean {
    if (
        bounds.nonNullBound(asked.declaration, asked.position) &&
        !bounds.nonNullBound(given.declaration, given.position)
    ) {
        return false;
    }
    if (bounds.plainBound(asked.declaration, asked.position) && !bounds.plainBound(given.declaration, given.position)) {
        return false;
    }
    const added = bounds.transferBound(asked.declaration, asked.position);
    const taken = bounds.numbers(asked.declaration, asked.position);
    const promised = bounds.numbers(given.declaration, given.position);
    if (taken !== null && (promised === null || !taken.contains(promised))) {
        return false;
    }
    if (added !== null && !grantsTransfer(bounds.transferBound(given.declaration, given.position), added)) {
        return false;
    }
    return (
        (!bounds.threadBound(asked.declaration, asked.position, sendable) ||
            bounds.threadBound(given.declaration, given.position, sendable)) &&
        (!bounds.threadBound(asked.declaration, asked.position, shareable) ||
            bounds.threadBound(given.declaration, given.position, shareable))
    );
}

export class Witnesses {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly contracts: borrow<Contracts, contracts>;
    private results: mut<Conformance, results>;

    constructor(bindings: Bindings, contracts: Contracts, results: mut<Conformance>) {
        this.bindings = bindings;
        this.contracts = contracts;
        this.results = results;
    }

    // Whether the method of a class takes each type constructor that the interface permits for this parameter.
    private takesConstructors(
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        pair: MemberMatch,
        slot: uint32,
        reports: mut<Reports>,
    ): boolean {
        const required = pair.required;
        const candidate = pair.candidate;
        if (!types.bounds.hasEntries(required, slot)) {
            return true;
        }
        const syntax = this.bindings.syntax();
        const site = syntax.span(definitionName(syntax, syntax.definition(candidate.position)));
        const count = types.bounds.binderArity(required, slot);
        if (!reports.admitWork(chargeConformance, count, site)) {
            return false;
        }
        for (let argument: uint32 = 0; argument < count; argument += 1) {
            const asked = new Variable(required, types.bounds.entry(required, slot, argument), false);
            const given = new Variable(candidate, types.bounds.entry(candidate, slot, argument), false);
            if (!grants(types.bounds, given, asked)) {
                return false;
            }
            const shape = types.bounds.shape(asked.declaration, asked.position);
            const offered = types.bounds.shape(given.declaration, given.position);
            if (shape !== null && (offered === null || !includesFields(types, offered, shape))) {
                return false;
            }
            const group = this.contracts.groupIndex(types.parameter(asked.declaration, asked.position));
            if (group === null) {
                continue;
            }
            const actual = types.parameter(given.declaration, given.position);
            for (let claim: uint32 = 0; claim < this.contracts.group(group).count(); claim += 1) {
                const bound = this.contracts.inGroup(this.contracts.group(group), claim);
                let search = new ClaimSearch(types, formation.substitutions, this.contracts, reports, site);
                if (search.find(actual, actual, bound, null, null) === null) {
                    return false;
                }
            }
        }
        return true;
    }

    private matches(
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        pair: MemberMatch,
        parent: Contract,
        reports: mut<Reports>,
    ): boolean {
        const syntax = this.bindings.syntax();
        const required = pair.required;
        const candidate = pair.candidate;
        const signature = pair.signature;
        const method = syntax.definition(candidate.position);
        const routine = syntax.production(method);
        if (!is<Routine>(routine) || !routine.modifiers.role.same(routineMethod) || routine.modifiers.restricted) {
            return false;
        }
        const requirement = syntax.definition(required.position);
        const arity = typeParameterCount(syntax, requirement);
        if (formation.work().kinds.shape(required) !== formation.work().kinds.shape(candidate)) {
            return false;
        }
        if (
            !formation.annotations
                .receiverAccess(syntax, method)
                .same(formation.annotations.receiverAccess(syntax, requirement))
        ) {
            return false;
        }
        const actual = formation.annotations.get(method);
        if (actual === null) {
            return false;
        }
        if (arity === 0) {
            return signature.position === actual.position;
        }
        const site = syntax.span(definitionName(syntax, method));
        if (!reports.admitWork(chargeConformance, arity, site)) {
            return false;
        }
        let argumentsList = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < arity; slot += 1) {
            if (
                !grants(types.bounds, new Variable(required, slot, false), new Variable(candidate, slot, false)) ||
                !this.takesConstructors(types, formation, pair, slot, reports)
            ) {
                return false;
            }
            argumentsList.append(types.parameter(candidate, slot));
        }
        const rename = formation.substitutions.bind(types, required, argumentsList, reports, site);
        if (rename === null) {
            return false;
        }
        for (let slot: uint32 = 0; slot < arity; slot += 1) {
            const parameter = types.parameter(required, slot);
            let search = new ClaimSearch(types, formation.substitutions, this.contracts, reports, site);
            if (!search.acceptsRestrictions(parameter, argumentsList.at(slot), parent.environment, rename)) {
                return false;
            }
            const added = types.bounds.shape(candidate, slot);
            if (added === null) {
                continue;
            }
            const promised = types.bounds.shape(required, slot);
            const applied =
                promised === null
                    ? null
                    : formation.substitutions.project(types, parent.environment, promised, reports, site);
            const offered =
                applied === null ? null : formation.substitutions.project(types, rename, applied, reports, site);
            if (offered === null || !includesFields(types, offered, added)) {
                return false;
            }
        }
        const renamed = formation.substitutions.project(types, rename, signature, reports, site);
        return renamed !== null && renamed.position === actual.position;
    }

    // A declaration as the answer means its signature is needed before the comparison can finish.
    member(
        this: mut<Witnesses>,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        contract: Contract,
        required: DeclarationId,
        reports: mut<Reports>,
    ): boolean | DeclarationId {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const site = syntax.span(contract.site);
        const head = contract.head;
        const owner = types.kind(contract.receiver).same(kindNominal) ? types.nominalOwner(contract.receiver) : null;
        if (this.results.answered(head, required, owner !== null)) {
            return true;
        }
        if (!reports.admitWork(chargeConformance, 1, site)) {
            return false;
        }
        const name = bindings.nameNode(required);
        const expected = formation.annotations.get(bindings.definition(required));
        if (expected === null) {
            return required;
        }
        const signature = formation.substitutions.project(types, contract.environment, expected, reports, site);
        if (signature === null) {
            return !reports.stopped();
        }
        if (owner === null) {
            this.results.evidence.recordRequirement(head, required, signature);
            return true;
        }
        const operator = bindings.operatorMethod(required);
        const method = operator === null ? bindings.instanceMember(owner, name) : null;
        const family =
            operator !== null
                ? bindings.operatorFamily(owner, operator.slot)
                : method === null
                  ? null
                  : bindings.siblings(method);
        if (family === null) {
            return this.results.refuse(head, required, Finding.plain(issueIMPL01, site, syntax.span(name)), reports);
        }
        const first = family.first;
        for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
            const candidate = bindings.overload(family, slot);
            const member = bindings.definition(candidate);
            const data = syntax.production(member);
            if (
                is<Routine>(data) &&
                data.modifiers.role.same(routineMethod) &&
                !data.modifiers.restricted &&
                formation.annotations.get(member) === null
            ) {
                return candidate;
            }
            if (bindings.quotedCount(candidate) !== 0 || bindings.hasDropDecorator(candidate)) {
                continue;
            }
            if (takesRest(syntax, member) !== takesRest(syntax, bindings.definition(required))) {
                continue;
            }
            if (this.matches(types, formation, new MemberMatch(required, candidate, signature), contract, reports)) {
                this.results.implement(head, required, candidate, typeParameterCount(syntax, member) !== 0);
                return true;
            }
            if (reports.stopped()) {
                return false;
            }
        }
        const place = syntax.span(bindings.nameNode(first));
        const finding =
            bindings.quotedCount(first) === 0
                ? Finding.plain(issueIMPL02, place, syntax.span(name))
                : Finding.hinted(issueAST05, place, syntax.span(name), quotedMember);
        return this.results.refuse(head, required, move(finding), reports);
    }

    check(this: mut<Witnesses>, types: mut<Types>, formation: mut<SignatureFormation>, reports: mut<Reports>): boolean {
        const limit = this.bindings.count();
        const groups = this.contracts.groupCount();
        for (let index: uint32 = 0; index < groups; index += 1) {
            const count = this.contracts.group(index).count();
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const contract = this.contracts.inGroup(this.contracts.group(index), slot);
                const parent = contract.environment.owner.position;
                for (let member = parent + 1; member < limit; member += 1) {
                    if (!this.bindings.syntax().belongsTo(member, parent)) {
                        break;
                    }
                    const required = this.bindings.declarationAt(member);
                    const answer = this.member(types, formation, contract, required, reports);
                    if (!is<Id<Declaration>>(answer) && !answer) {
                        return false;
                    }
                }
            }
        }
        return true;
    }
}

// A caller can acknowledge a condition stated on the interface. It cannot see a list of permitted input values.
export function checkSuppliers(
    bindings: Bindings,
    evidence: MemberEvidence,
    rows: Declarations,
    reports: mut<Reports>,
): boolean {
    for (let pair: uint32 = 0; pair < evidence.count(); pair += 1) {
        const supplier = evidence.supplier(pair);
        const header = rows.at(supplier);
        if (!is<CallableHeader>(header)) {
            continue;
        }
        const contract = evidence.required(pair);
        const syntax = bindings.syntax();
        const acknowledged = syntax.items.obligation(bindings.definition(contract).position) !== null;
        if (header.external === null) {
            if (acknowledged || syntax.items.obligation(bindings.definition(supplier).position) === null) {
                continue;
            }
        } else {
            const rules = rows.rules(header.external);
            if ((!rules.unsafe || acknowledged) && !rules.limited()) {
                continue;
            }
        }
        const site = bindings.syntax().span(bindings.definition(supplier));
        const required = bindings.syntax().span(bindings.nameNode(contract));
        if (!reports.report(Finding.plain(issueEXTERNAL02, site, required))) {
            return false;
        }
    }
    return true;
}
