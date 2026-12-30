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
import { routineMethod, routineStaticMethod } from "../../syntax/tokens/declaration-roles.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { takesRest, typeParameterCount } from "../../names/bindings/inputs.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { issueAST05, issueEXTERNAL02, issueIMPL01, issueIMPL02 } from "../../diagnostics/codes.js";
import { kindNominal, kindVoid } from "../../types/domains/domains.js";
import { staticRequirement } from "../inputs/type-syntax.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type TypeId,
    type TypeRow,
    Capability,
    Equal,
    Together,
    Either,
    conditionTerms,
} from "../../types/rows/type-rows.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import type { ValueRequirements } from "../../types/relations/requirements.js";
import type { Syntax } from "../../syntax/tree/tree.js";

import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import { type Contract, type Contracts } from "./contracts.js";

const quotedMember =
    "A method with an ast parameter cannot be the member of an interface. Each call gives it another body.";

// Check the full inherited requirement set. Empty is nominal.
export function slotsOnly(bindings: Bindings, owner: DeclarationId): boolean {
    const syntax = bindings.syntax();
    let found = false;
    for (let i = owner.position + 1; i < bindings.count() && syntax.belongsTo(i, owner.position); i += 1) {
        const member = bindings.declarationAt(i);
        if (bindings.operatorMethod(member) === null) {
            return false;
        }
        found = true;
    }
    return found;
}

// Once the signature uniquely selects a generic implementation, check
// its domain in the relation pass under the claim's enclosing substitution.
// Input equality determines the candidate independently of bounds.
export class MethodPair implements ImplicitlyCopyable {
    readonly head: NodeId;
    readonly required: DeclarationId;
    readonly candidate: DeclarationId;
    constructor(head: NodeId, required: DeclarationId, candidate: DeclarationId) {
        this.head = head;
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
            appendRow(this.methods, new MethodPair(head, required, candidate));
        }
    }

    count(): uint32 {
        return rowCount(this.methods);
    }

    pair(index: uint32): MethodPair {
        return rowAt(this.methods, index);
    }

    checkDomains(
        this: mut<Conformance>,
        syntax: Syntax,
        types: mut<Types>,
        values: ValueRequirements,
        reports: mut<Reports>,
    ): boolean {
        if (!this.domains(syntax, types, values, reports)) {
            return false;
        }
        this.checked = rowCount(this.methods);
        return true;
    }

    domains(syntax: Syntax, types: mut<Types>, values: ValueRequirements, reports: mut<Reports>): boolean {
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
                    requiresValue(types, pair.required, slot)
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

// A method can use a value where the contract guarantees one. Send
// alone is also true of void, for which no result travels.
function needsValue(types: Types, predicate: TypeId): boolean {
    const shape = types.at(predicate).shape;
    if (is<Capability>(shape)) {
        const thread = shape.declaration.threadRequirement();
        return thread === null || !thread.send;
    }
    if (is<Equal>(shape)) {
        return !types.open(shape.expected) && !types.kind(shape.expected).same(kindVoid);
    }
    if (!is<Together | Either>(shape)) {
        return !types.kind(predicate).open();
    }
    const every = is<Either>(shape);
    const terms = conditionTerms(shape);
    for (let i: uint32 = 0; i < terms.count; i += 1) {
        if (needsValue(types, types.argument(terms, i)) !== every) {
            return !every;
        }
    }
    return every && terms.count !== 0;
}

function requiresValue(types: Types, owner: DeclarationId, slot: uint32): boolean {
    const variable = types.parameterAt(owner, slot);
    if (variable === null) {
        return false;
    }
    const facts = types.bounds.conditions(variable);
    for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
        if (needsValue(types, rowAt(facts, i).predicate)) {
            return true;
        }
    }
    return false;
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

    private matches(
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        pair: MemberMatch,
        reports: mut<Reports>,
    ): boolean {
        const syntax = this.bindings.syntax();
        const required = pair.required;
        const candidate = pair.candidate;
        const signature = pair.signature;
        const method = syntax.definition(candidate.position);
        const routine = syntax.production(method);
        const shared = staticRequirement(this.bindings, this.bindings.definition(required));
        const role = shared ? routineStaticMethod : routineMethod;
        if (!is<Routine>(routine) || !routine.modifiers.role.same(role) || routine.modifiers.restricted) {
            return false;
        }
        const requirement = syntax.definition(required.position);
        const arity = typeParameterCount(syntax, requirement);
        if (formation.work().kinds.shape(required) !== formation.work().kinds.shape(candidate)) {
            return false;
        }
        if (
            !shared &&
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
            argumentsList.append(types.parameter(candidate, slot));
        }
        const rename = formation.substitutions.bind(types, required, argumentsList, reports, site);
        if (rename === null) {
            return false;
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
        const shared = staticRequirement(this.bindings, this.bindings.definition(required));
        const method =
            operator !== null
                ? null
                : shared
                  ? bindings.staticMember(owner, name)
                  : bindings.instanceMember(owner, name);
        const family =
            operator !== null
                ? bindings.operatorFamily(owner, operator.slot)
                : method === null
                  ? null
                  : bindings.siblings(method);
        if (family === null) {
            const instance = shared ? bindings.instanceMember(owner, name) : null;
            const failure =
                instance === null
                    ? Finding.plain(issueIMPL01, site, syntax.span(name))
                    : Finding.plain(issueIMPL02, syntax.span(bindings.nameNode(instance)), syntax.span(name));
            return this.results.refuse(head, required, move(failure), reports);
        }
        const first = family.first;
        for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
            const candidate = bindings.overload(family, slot);
            const member = bindings.definition(candidate);
            const data = syntax.production(member);
            if (
                is<Routine>(data) &&
                data.modifiers.role.same(shared ? routineStaticMethod : routineMethod) &&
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
            if (this.matches(types, formation, new MemberMatch(required, candidate, signature), reports)) {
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
