import { kindUInt32 } from "../../types/domains/domains.js";
// A module with a file for this target offers exactly what its file for all targets says. The left side is always the latter.
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueEXTERNAL02, issueLINK08 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import { beside, type Declaration, type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { parameters, typeParameterCount, typeParameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { sendable, shareable } from "../../names/declarations/standard.js";
import {
    ClassValue,
    DeclaredType,
    Family,
    firstSource,
    type TypeTarget,
    type ValueBinding,
} from "../../names/declarations/symbol.js";
import { type ImplicitlyCopyable, type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { Span } from "../../source/span.js";
import { Constructor, Field, ModuleConstant, OperatorKey, Parameter, Routine } from "../../syntax/nodes/declaration.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import { externalClass } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Environment } from "../../types/rows/environments.js";
import { ConstructorInput, StaticInput, ValueInput, ConditionInput } from "../../types/formation/bounds.js";
import { rowCount, rowAt, appendRow, createList, popRow, type List } from "../../platform/list.js";
import { nextBinder } from "../../names/bindings/arguments.js";
import { fieldOn } from "./shape-bounds.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import { prove, Question, Proven } from "./conditions.js";
import type { Types } from "../../types/formation/formation.js";
import { Fields, noArguments, type TypeRow, type TypeId, type Variable } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { Comparison, Sides } from "./counterpart.js";
import {
    AliasHeader,
    CallableHeader,
    ClassHeader,
    ConstantHeader,
    FieldHeader,
    InterfaceHeader,
} from "../types/publication.js";

function inputName(syntax: Syntax, parameter: NodeId): NodeId {
    const data = syntax.production(parameter);
    if (!is<Parameter>(data)) {
        throw new Error("Expected an input");
    }
    return data.name.of(parameter);
}

export function publicMember(bindings: Bindings, id: DeclarationId): boolean {
    const data = bindings.syntax().production(bindings.definition(id));
    if (is<Field>(data)) {
        return !data.restricted;
    }
    if (is<Constructor>(data)) {
        return !data.restricted;
    }
    if (is<ModuleConstant>(data)) {
        return !data.restricted;
    }
    return is<Routine>(data) && !data.modifiers.restricted;
}

class Demand implements ImplicitlyCopyable {
    readonly formal: TypeId;
    readonly target: DeclarationId;
    readonly predicate: TypeId;
    readonly width: uint32;

    constructor(formal: TypeId, target: DeclarationId, predicate: TypeId, width: uint32) {
        this.formal = formal;
        this.target = target;
        this.predicate = predicate;
        this.width = width;
    }
}

function width(syntax: Syntax, list: NodeId): uint32 {
    let count: uint32 = 0;
    let next = list.position;
    while (next < syntax.subtreeEnd(list)) {
        const input = nextBinder(syntax, list, next);
        if (input === null) {
            break;
        }
        next = input.position + 1;
        count += 1;
    }
    return count;
}

function mismatch(syntax: Syntax, site: NodeId, related: NodeId | null): Finding {
    const other = related === null ? null : syntax.span(related);
    return Finding.named(issueLINK08, syntax.span(site), spelling(syntax, site), other);
}

export class Forms {
    private comparison: Comparison;
    private reports: mut<Reports, reports>;
    private demands: List<Demand>;
    private finished: PairIndex;

    constructor(reports: mut<Reports>) {
        this.comparison = new Comparison();
        this.reports = reports;
        this.demands = createList<Demand>();
        this.finished = new PairIndex();
    }

    native(this: mut<Forms>): void {
        this.comparison.native = true;
    }

    private differs(this: mut<Forms>, sides: Sides, site: NodeId, related: NodeId | null): void {
        this.reports.report(mismatch(sides.bindings.syntax(), site, related));
    }

    private same(this: mut<Forms>, sides: Sides, left: TypeId, right: TypeId, site: NodeId): boolean {
        return this.comparison.same(sides, left, right, sides.bindings.syntax().span(site), this.reports);
    }

    // The interfaces of a class or of a type parameter, in any order.
    private claims(this: mut<Forms>, sides: Sides, left: TypeId, right: TypeId, site: NodeId): boolean {
        const headers: borrow<Headers> = sides.headers;
        const count = headers.claimCount(left);
        if (count !== headers.claimCount(right)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const own = headers.claim(left, slot).environment;
            let found = false;
            for (let other: uint32 = 0; !found && other < count; other += 1) {
                found = this.claim(sides, own, headers.claim(right, other).environment, site);
            }
            if (!found) {
                return false;
            }
        }
        return true;
    }

    private claim(this: mut<Forms>, sides: Sides, left: Environment, right: Environment, site: NodeId): boolean {
        if (left.count !== right.count || !this.comparison.declaration(sides, left.owner, right.owner)) {
            return false;
        }
        const types = sides.headers.types();
        for (let position: uint32 = 0; position < left.count; position += 1) {
            const own = types.argument(left.actuals, position);
            if (!this.same(sides, own, types.argument(right.actuals, position), site)) {
                return false;
            }
        }
        return true;
    }

    // Entries have dense positions following the written inputs. The
    // traversal checks their domains too, without recursing on the type.
    private parameter(this: mut<Forms>, sides: Sides, left: Variable, right: Variable, site: NodeId): boolean {
        const headers: borrow<Headers> = sides.headers;
        const types = headers.types();
        const owner = left.declaration;
        const other = right.declaration;
        const slot = left.position;
        const own = types.bounds.domain(owner, slot);
        const next = types.bounds.domain(other, slot);
        if (
            !types.bounds.sameStorage(owner, other, slot) ||
            (headers.valueRequirement(owner, slot) === null) !== (headers.valueRequirement(other, slot) === null)
        ) {
            return false;
        }
        const a = types.bounds.defaultType(owner, slot);
        const b = types.bounds.defaultType(other, slot);
        if (a === null ? b !== null : b === null || !this.same(sides, a, b, site)) {
            return false;
        }
        if (is<ValueInput>(own)) {
            return is<ValueInput>(next);
        }
        if (is<ConditionInput>(own)) {
            return is<ConditionInput>(next);
        }
        if (is<StaticInput>(own)) {
            return is<StaticInput>(next) && this.same(sides, own.domain, next.domain, site);
        }
        if (
            !is<ConstructorInput>(next) ||
            own.entries.count !== next.entries.count ||
            is<ConditionInput>(own.result) !== is<ConditionInput>(next.result)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < own.entries.count; i += 1) {
            if (!this.same(sides, types.argument(own.entries, i), types.argument(next.entries, i), site)) {
                return false;
            }
        }
        const promised = own.promise;
        const needed = next.promise;
        return needed === null || (promised !== null && this.same(sides, promised, needed, site));
    }

    private statedFields(this: mut<Forms>, sides: Sides, subject: TypeId, record: TypeId, site: NodeId): boolean {
        const types = sides.headers.types();
        const count = types.recordNames(record).count;
        if (!this.reports.admitWork(chargeRelation, count, sides.bindings.syntax().span(site))) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const field = fieldOn(sides.bindings, sides.headers, subject, types.fieldName(record, i));
            if (field === null || !this.same(sides, field.type, types.argument(record, i), site)) {
                return false;
            }
        }
        return true;
    }

    private obligations(this: mut<Forms>, sides: Sides, left: TypeId, right: TypeId, count: uint32): void {
        const types = sides.headers.types();
        const target = types.variable(right).declaration;
        const site = sides.bindings.nameNode(target);
        const facts = types.bounds.conditions(left);
        const needs = types.bounds.conditions(right);
        for (let i: uint32 = 0; i < rowCount(needs); i += 1) {
            const demand: TypeId = rowAt(needs, i).predicate;
            const shape = types.at(demand).shape;
            let stated = is<Fields>(shape) && this.statedFields(sides, left, shape.record, site);
            for (let j: uint32 = 0; !stated && j < rowCount(facts); j += 1) {
                stated = this.same(sides, rowAt(facts, j).predicate, demand, site);
            }
            if (!stated) {
                appendRow(this.demands, new Demand(left, target, demand, count));
            }
        }
    }

    parameters(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        const bindings: borrow<Bindings> = sides.bindings;
        const types = sides.headers.types();
        const syntax = bindings.syntax();
        const first = bindings.definition(left);
        const second = bindings.definition(right);
        if (typeParameterCount(syntax, first) !== typeParameterCount(syntax, second)) {
            return false;
        }
        const list = typeParameters(syntax, first);
        const others = typeParameters(syntax, second);
        if (list === null || others === null) {
            return list === null && others === null;
        }
        const count = width(syntax, list);
        if (count !== width(syntax, others)) {
            return false;
        }
        const site = bindings.nameNode(right);
        const mark = rowCount(this.demands);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const own = types.parameterAt(left, slot);
            const other = types.parameterAt(right, slot);
            if (own === null || other === null) {
                throw new Error("Missing type parameter");
            }
            if (!this.parameter(sides, types.variable(own), types.variable(other), site)) {
                while (rowCount(this.demands) > mark) {
                    popRow(this.demands);
                }
                return false;
            }
            this.obligations(sides, own, other, count);
        }
        return true;
    }

    // Release the read view of the two signatures before forming the projections.
    // Locate the first excluded input at the implementation and relate the common declaration.
    excluded(this: mut<Forms>, bindings: Bindings, headers: mut<Headers>): Finding | null {
        const mark = headers.claimMark();
        for (let i: uint32 = 0; i < rowCount(this.demands); i += 1) {
            const demand: Demand = rowAt(this.demands, i);
            const owner = headers.types().variable(demand.formal).declaration;
            const site = bindings.nameNode(owner);
            let parameters = new IdList<TypeRow>();
            for (let j: uint32 = 0; j < demand.width; j += 1) {
                parameters.append(headers.editTypes().parameter(owner, j));
            }
            const scope = headers.editTypes().environment(demand.target, parameters, null);
            const test = headers.project(scope, demand.predicate, this.reports, bindings.syntax().span(site));
            if (
                test === null ||
                !is<Proven>(
                    prove(bindings, headers, new Question(demand.formal, test, noArguments, site), this.reports),
                )
            ) {
                headers.rewindClaims(mark);
                return mismatch(bindings.syntax(), bindings.nameNode(demand.target), site);
            }
        }
        return null;
    }

    // A device implementation has the receiver as its first ordinary input.
    // Compare open types under the two binders, before requesting any instance.
    device(this: mut<Forms>, sides: Sides, method: DeclarationId, body: DeclarationId, place: boolean): boolean {
        const bindings: borrow<Bindings> = sides.bindings;
        const headers: borrow<Headers> = sides.headers;
        const owner = bindings.parent(method);
        if (owner === null || bindings.parent(body) !== null) {
            return false;
        }
        const parent = headers.at(owner);
        if (
            !is<ClassHeader>(parent) ||
            parent.rule === null ||
            parent.rule.device === null ||
            !parent.rule.copied() ||
            parent.rule.handle()
        ) {
            return false;
        }
        const first = headers.at(method);
        const second = headers.at(body);
        if (
            !is<CallableHeader>(first) ||
            !is<CallableHeader>(second) ||
            first.receiver === null ||
            second.external !== null ||
            second.suspension !== null ||
            second.receiver !== null
        ) {
            return false;
        }
        const types: borrow<Types> = headers.types();
        const left = first.signature;
        const right = second.signature;
        const count = types.parameterCount(left);
        const extra: uint32 = place ? 2 : 1;
        if (
            types.parameterCount(right) !== count + extra ||
            !types.resultBinding(right).access.value() ||
            !first.receiver.same(types.parameterAccess(right, 0)) ||
            !types.parameterType(right, 0).same(parent.type)
        ) {
            return false;
        }
        if (
            place &&
            (!types.kind(types.parameterType(right, count + 1)).same(kindUInt32) ||
                !types.parameterAccess(right, count + 1).read())
        ) {
            return false;
        }
        const site = bindings.nameNode(body);
        this.comparison.within(method, body);
        if (
            !this.parameters(sides, method, body) ||
            !this.same(sides, types.resultType(left), types.resultType(right), site)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (
                !types.parameterAccess(left, i).same(types.parameterAccess(right, i + 1)) ||
                !this.same(sides, types.parameterType(left, i), types.parameterType(right, i + 1), site)
            ) {
                return false;
            }
        }
        return true;
    }

    callable(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        const bindings: borrow<Bindings> = sides.bindings;
        const headers: borrow<Headers> = sides.headers;
        const first = headers.at(left);
        const second = headers.at(right);
        if (!is<CallableHeader>(first) || !is<CallableHeader>(second)) {
            return false;
        }
        const receiver = first.receiver;
        const other = second.receiver;
        if (receiver === null || other === null) {
            if (receiver !== null || other !== null) {
                return false;
            }
        } else if (!receiver.same(other)) {
            return false;
        }
        this.comparison.within(left, right);
        const result =
            this.same(sides, first.signature, second.signature, bindings.nameNode(right)) &&
            this.parameters(sides, left, right);
        this.comparison.within(null, null);
        return result;
    }

    // The functions with one name. Each has one that is the same on the other side. No two of a side are the same. Those that
    // are left stand for each other in their order, so each difference has one finding.
    private functions(
        this: mut<Forms>,
        sides: Sides,
        left: IdList<Declaration>,
        right: IdList<Declaration>,
        site: NodeId,
        related: NodeId,
    ): void {
        const bindings: borrow<Bindings> = sides.bindings;
        let used = new PairIndex();
        let missing = new IdList<Declaration>();
        for (let slot: uint32 = 0; slot < left.count(); slot += 1) {
            let found = false;
            for (let other: uint32 = 0; !found && other < right.count(); other += 1) {
                if (used.lookup(other, 0) !== null || !this.callable(sides, left.at(slot), right.at(other))) {
                    continue;
                }
                used.insert(other, 0, 0);
                found = true;
                this.inputs(sides, left.at(slot), right.at(other));
            }
            if (this.reports.stopped()) {
                return;
            }
            if (!found) {
                missing.append(left.at(slot));
            }
        }
        let next: uint32 = 0;
        for (let other: uint32 = 0; other < right.count(); other += 1) {
            if (used.lookup(other, 0) !== null) {
                continue;
            }
            this.differs(
                sides,
                bindings.nameNode(right.at(other)),
                next < missing.count() ? bindings.nameNode(missing.at(next)) : related,
            );
            next += 1;
        }
        for (; next < missing.count(); next += 1) {
            this.differs(sides, site, bindings.nameNode(missing.at(next)));
        }
    }

    // The AST of a class has the names of the inputs of its constructor. Nothing shows those of another function.
    private inputs(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): void {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const first = sides.bindings.definition(left);
        const second = sides.bindings.definition(right);
        const list = parameters(syntax, first);
        const others = parameters(syntax, second);
        if (!is<Constructor>(syntax.production(first)) || list === null || others === null) {
            return;
        }
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            const own = inputName(syntax, syntax.child(first, list.first + slot));
            const other = inputName(syntax, syntax.child(second, others.first + slot));
            const parts = hasParts(syntax, own);
            if (parts === hasParts(syntax, other) && (parts || spelling(syntax, own) === spelling(syntax, other))) {
                continue;
            }
            this.differs(sides, other, own);
            return;
        }
    }

    private fields(sides: Sides, owner: DeclarationId): IdList<Declaration> {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        let result = new IdList<Declaration>();
        for (
            let position = owner.position + 1;
            position < sides.bindings.count() && syntax.belongsTo(position, owner.position);
            position += 1
        ) {
            const id = sides.bindings.declarationAt(position);
            const data = syntax.production(sides.bindings.definition(id));
            if (is<Field>(data) && !data.restricted) {
                result.append(id);
            }
        }
        return move(result);
    }

    // The public fields of both classes stand in one order. If one side has another field, that is the difference.
    private order(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): void {
        const own = this.fields(sides, left);
        const others = this.fields(sides, right);
        if (own.count() !== others.count()) {
            return;
        }
        for (let position: uint32 = 0; position < own.count(); position += 1) {
            const site = sides.bindings.nameNode(others.at(position));
            const related = sides.bindings.nameNode(own.at(position));
            const syntax: borrow<Syntax> = sides.bindings.syntax();
            if (spelling(syntax, site) === spelling(syntax, related)) {
                continue;
            }
            const known = this.member(sides, right, own.at(position));
            const given = this.member(sides, left, others.at(position));
            const both =
                known !== null &&
                given !== null &&
                publicMember(sides.bindings, known.first) &&
                publicMember(sides.bindings, given.first);
            if (both) {
                this.differs(sides, site, related);
            }
            return;
        }
    }

    // Public class exports may resolve through a link. Hidden types still belong to the selected file.
    private declared(sides: Sides, left: DeclarationId, right: DeclarationId, visible: boolean): boolean {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const bindings: borrow<Bindings> = sides.bindings;
        return (
            (visible ||
                syntax.homeOf(bindings.definition(right)) ===
                    syntax.inForce(syntax.homeOf(bindings.definition(left)))) &&
            spelling(syntax, bindings.nameNode(left)) === spelling(syntax, bindings.nameNode(right))
        );
    }

    // Those that a user of the class can call.
    private family(sides: Sides, value: Family): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let slot: uint32 = 0; slot < value.count(); slot += 1) {
            const id = sides.bindings.overload(value, slot);
            if (publicMember(sides.bindings, id)) {
                result.append(id);
            }
        }
        return move(result);
    }

    // The member with the same name, also if it is private. Operators and constructors have no name of their own.
    member(sides: Sides, owner: DeclarationId, id: DeclarationId): Family | null {
        const node = sides.bindings.definition(id);
        const data = sides.bindings.syntax().production(node);
        const isStatic = beside(data);
        if (is<Constructor>(data)) {
            const found = sides.bindings.initializer(owner);
            return found === null ? null : sides.bindings.siblings(found);
        }
        if (is<Routine>(data) && is<OperatorKey>(sides.bindings.syntax().production(data.name.of(node)))) {
            const group = sides.bindings.operatorMethod(id);
            if (group === null) {
                throw new Error("Operator without a group");
            }
            return sides.bindings.operatorFamily(owner, group.slot);
        }
        const site = sides.bindings.nameNode(id);
        const found = isStatic ? sides.bindings.staticMember(owner, site) : sides.bindings.instanceMember(owner, site);
        return found === null ? null : sides.bindings.siblings(found);
    }

    private field(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        const headers: borrow<Headers> = sides.headers;
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const bindings: borrow<Bindings> = sides.bindings;
        const first = headers.at(left);
        const second = headers.at(right);
        const data = syntax.production(bindings.definition(left));
        const other = syntax.production(bindings.definition(right));
        return (
            is<FieldHeader>(first) &&
            is<FieldHeader>(second) &&
            is<Field>(data) &&
            is<Field>(other) &&
            first.frozen === second.frozen &&
            first.access.same(second.access) &&
            this.same(sides, first.type, second.type, bindings.nameNode(right))
        );
    }

    private constant(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId, site: NodeId): boolean {
        const headers: borrow<Headers> = sides.headers;
        const type = headers.at(left);
        const other = headers.at(right);
        if (!is<ConstantHeader>(type) || !is<ConstantHeader>(other) || !this.same(sides, type.type, other.type, site)) {
            return false;
        }
        const a = headers.types().quoted.named(sides.bindings.definition(left));
        const b = headers.types().quoted.named(sides.bindings.definition(right));
        return a === null ? b === null : b !== null && a.same(b);
    }

    private members(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): void {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const bindings: borrow<Bindings> = sides.bindings;
        for (
            let position = left.position + 1;
            position < bindings.count() && syntax.belongsTo(position, left.position);
            position += 1
        ) {
            const id = bindings.declarationAt(position);
            if (!publicMember(sides.bindings, id)) {
                continue;
            }
            const own = this.member(sides, left, id);
            if (own === null) {
                throw new Error("Member without a class");
            }
            const group = this.family(sides, own);
            if (!group.at(0).same(id)) {
                continue;
            }
            const found = this.member(sides, right, id);
            const site =
                found === null || !publicMember(sides.bindings, found.first)
                    ? bindings.nameNode(right)
                    : bindings.nameNode(found.first);
            const others = found === null ? new IdList<Declaration>() : this.family(sides, found);
            if (others.count() === 0) {
                this.differs(sides, bindings.nameNode(right), bindings.nameNode(id));
            } else if (is<Routine | Constructor>(syntax.production(bindings.definition(id)))) {
                this.functions(sides, group, others, site, bindings.nameNode(id));
            } else if (!this.field(sides, id, others.at(0)) && !this.constant(sides, id, others.at(0), site)) {
                this.differs(sides, site, bindings.nameNode(id));
            }
            if (this.reports.stopped()) {
                return;
            }
        }
        this.order(sides, left, right);
        // What only the file of the target has.
        for (
            let position = right.position + 1;
            position < bindings.count() && syntax.belongsTo(position, right.position);
            position += 1
        ) {
            const id = bindings.declarationAt(position);
            if (!publicMember(sides.bindings, id)) {
                continue;
            }
            const found = this.member(sides, left, id);
            if (found === null || this.family(sides, found).count() === 0) {
                this.differs(sides, bindings.nameNode(id), bindings.nameNode(left));
            }
            if (this.reports.stopped()) {
                return;
            }
        }
    }

    private external(sides: Sides, id: DeclarationId): boolean {
        return externalClass(sides.bindings.syntax().production(sides.bindings.definition(id)));
    }

    // Without a constructor a class of the program is made from nothing, and the platform makes the values of its own.
    private made(sides: Sides, id: DeclarationId): boolean {
        return sides.bindings.initializer(id) === null && !this.external(sides, id);
    }

    private threads(this: mut<Forms>, sides: Sides, left: ClassHeader, right: ClassHeader, site: Span): boolean {
        const headers: borrow<Headers> = sides.headers;
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const sends = headers.threadNeeds(syntax, left.type, sendable, this.reports, site);
        if (!sends.same(headers.threadNeeds(syntax, right.type, sendable, this.reports, site))) {
            return false;
        }
        const shares = headers.threadNeeds(syntax, left.type, shareable, this.reports, site);
        return shares.same(headers.threadNeeds(syntax, right.type, shareable, this.reports, site));
    }

    private class(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        const headers: borrow<Headers> = sides.headers;
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const bindings: borrow<Bindings> = sides.bindings;
        const first = headers.at(left);
        const second = headers.at(right);
        if (!is<ClassHeader>(first) || !is<ClassHeader>(second)) {
            return false;
        }
        const types = headers.types();
        const a = types.nominalCapability(first.type);
        const b = types.nominalCapability(second.type);
        if (
            !this.parameters(sides, left, right) ||
            (a === null ? b !== null : b === null || !a.same(b)) ||
            !this.claims(sides, first.type, second.type, bindings.nameNode(right)) ||
            !this.comparison.loans(sides, left, right) ||
            this.made(sides, left) !== this.made(sides, right) ||
            (headers.dropHook(left) === null) !== (headers.dropHook(right) === null) ||
            headers.requiresFinish(left) !== headers.requiresFinish(right)
        ) {
            return false;
        }
        // Nothing is stated about a class without a body here.
        return (
            this.external(sides, left) ||
            (first.reference === second.reference &&
                this.threads(sides, first, second, syntax.span(bindings.nameNode(right))))
        );
    }

    private interface(this: mut<Forms>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        const headers: borrow<Headers> = sides.headers;
        const bindings: borrow<Bindings> = sides.bindings;
        const first = headers.at(left);
        const second = headers.at(right);
        return (
            is<InterfaceHeader>(first) &&
            is<InterfaceHeader>(second) &&
            this.parameters(sides, left, right) &&
            this.claims(sides, first.self, second.self, bindings.nameNode(right))
        );
    }

    private type(
        this: mut<Forms>,
        sides: Sides,
        left: DeclarationId,
        right: DeclarationId,
        site: NodeId,
        exportedAt: NodeId | null,
    ): void {
        if (this.finished.insert(left.position, 0, 0) !== null) {
            return;
        }
        const related = exportedAt ?? sides.bindings.nameNode(left);
        const first = sides.headers.at(left);
        const second = sides.headers.at(right);
        if (is<AliasHeader>(first)) {
            const fits =
                is<AliasHeader>(second) &&
                this.parameters(sides, left, right) &&
                this.same(sides, first.target, second.target, site);
            if (!fits && !this.reports.stopped()) {
                this.differs(sides, site, related);
            }
            return;
        }
        if (
            is<ClassHeader>(first) &&
            is<ClassHeader>(second) &&
            !this.declared(sides, left, right, exportedAt !== null)
        ) {
            this.differs(sides, site, sides.bindings.nameNode(left));
            return;
        }
        const fits = is<ClassHeader>(first) ? this.class(sides, left, right) : this.interface(sides, left, right);
        if (this.reports.stopped()) {
            return;
        }
        if (fits || (is<ClassHeader>(first) ? is<ClassHeader>(second) : is<InterfaceHeader>(second))) {
            if (!fits) {
                this.differs(sides, site, related);
            }
            this.members(sides, left, right);
        } else {
            this.differs(sides, site, related);
        }
    }

    // A type of the language, one of another module, or one of the file itself.
    private typeTarget(
        this: mut<Forms>,
        sides: Sides,
        left: TypeTarget | null,
        right: TypeTarget | null,
        site: NodeId,
        related: NodeId,
    ): boolean {
        if (left === null || right === null) {
            return left === null && right === null;
        }
        if (is<CoreDeclaration>(left)) {
            return is<CoreDeclaration>(right) && left.id.same(right.id);
        }
        if (!is<DeclaredType>(left) || !is<DeclaredType>(right)) {
            return false;
        }
        if (!sides.bindings.syntax().outlined(left.site)) {
            return left.owner.same(right.owner);
        }
        const target = sides.bindings.counterpart(left.owner);
        if (target === null || !target.same(right.owner)) {
            return false;
        }
        this.type(sides, left.owner, right.owner, site, related);
        return true;
    }

    private value(
        this: mut<Forms>,
        sides: Sides,
        left: ValueBinding | null,
        right: ValueBinding | null,
        site: NodeId,
        related: NodeId,
    ): boolean {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const bindings: borrow<Bindings> = sides.bindings;
        if (left === null || right === null) {
            return left === null && right === null;
        }
        if (is<CoreDeclaration>(left)) {
            return is<CoreDeclaration>(right) && left.id.same(right.id);
        }
        const first = firstSource(left);
        const second = firstSource(right);
        if (first === null || second === null) {
            return first === null && second === null;
        }
        if (!syntax.outlined(bindings.definition(first))) {
            return first.same(second) && (!is<Family>(left) || (is<Family>(right) && left.count() === right.count()));
        }
        // A class is compared as a type.
        if (is<ClassValue>(left)) {
            const paired = bindings.counterpart(left.owner);
            return is<ClassValue>(right) && paired !== null && paired.same(right.owner);
        }
        if (is<Family>(left)) {
            if (!is<Family>(right)) {
                return false;
            }
            const own = this.family(sides, left);
            const others = this.family(sides, right);
            this.functions(sides, own, others, site, related);
            return true;
        }
        return this.constant(sides, first, second, site);
    }

    private exported(this: mut<Forms>, sides: Sides, name: NameId, other: NameId | null, file: SyntaxFile): void {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const bindings: borrow<Bindings> = sides.bindings;
        const type = bindings.exportedType(name);
        const value = bindings.exportedValue(name);
        const related = bindings.exportSite(name);
        if ((type === null && value === null) || related === null) {
            return;
        }
        const target = other === null ? null : bindings.exportedType(other);
        const targets = other === null ? null : bindings.exportedValue(other);
        const site = other === null || (target === null && targets === null) ? null : bindings.exportSite(other);
        if (site === null) {
            const unit = file.parsed.unit();
            const end = unit.text().length;
            const place = new Span(unit.key(), end, end);
            this.reports.report(Finding.named(issueLINK08, place, spelling(syntax, related), syntax.span(related)));
            return;
        }
        const before = this.reports.findingCount();
        const fits = this.typeTarget(sides, type, target, site, related);
        // A class has both, and one finding is enough.
        if (fits && (this.reports.findingCount() !== before || this.value(sides, value, targets, site, related))) {
            return;
        }
        if (!this.reports.stopped()) {
            this.differs(sides, site, related);
        }
    }

    file(this: mut<Forms>, sides: Sides, form: uint32): void {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const bindings: borrow<Bindings> = sides.bindings;
        const file = syntax.file(form);
        const other = syntax.file(syntax.inForce(form));
        for (let word: uint32 = 0; word < file.parsed.rows.words.count(); word += 1) {
            const target = other.findName(file.parsed.rows.words.key(word));
            this.exported(sides, new Id<string>(file.nameBase + word), target, other);
            if (this.reports.stopped()) {
                return;
            }
        }
        for (let word: uint32 = 0; word < other.parsed.rows.words.count(); word += 1) {
            const name = new Id<string>(other.nameBase + word);
            if (bindings.exportedType(name) === null && bindings.exportedValue(name) === null) {
                continue;
            }
            const own = file.findName(other.parsed.rows.words.key(word));
            if (own !== null && (bindings.exportedType(own) !== null || bindings.exportedValue(own) !== null)) {
                continue;
            }
            const site = bindings.exportSite(name);
            if (site !== null) {
                this.differs(sides, site, null);
            }
            if (this.reports.stopped()) {
                return;
            }
        }
    }

    // Where the file of the target has the name of a type that it does not export: at its declaration, or at its import.
    private place(sides: Sides, left: DeclarationId, right: DeclarationId): NodeId {
        const syntax: borrow<Syntax> = sides.bindings.syntax();
        const file = syntax.file(syntax.inForce(syntax.homeOf(sides.bindings.definition(left))));
        const name = file.findName(spelling(syntax, sides.bindings.nameNode(left)));
        const imported = name === null ? null : sides.bindings.importedType(name);
        return imported ?? sides.bindings.nameNode(right);
    }

    // Types that are not exported and that something exported mentions. Comparing them can name others.
    mentioned(this: mut<Forms>, sides: Sides): void {
        while (this.comparison.named.count() !== 0 && !this.reports.stopped()) {
            const left = this.comparison.named.pop();
            const right = sides.bindings.counterpart(left);
            if (right === null) {
                continue;
            }
            const site = this.place(sides, left, right);
            this.type(sides, left, right, site, null);
        }
    }
}

// Header questions can reach a pair before all other signatures are available.
export function checkPairedBody(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    body: DeclarationId,
    reports: mut<Reports>,
): boolean {
    const first = headers.at(id);
    const second = headers.at(body);
    if (
        is<CallableHeader>(first) &&
        first.external !== null &&
        is<CallableHeader>(second) &&
        second.suspension === null &&
        headers.hasBody(bindings, body)
    ) {
        let forms = new Forms(reports);
        const rule = headers.rules(first.external).effects.device;
        const sides = new Sides(bindings, headers);
        const matches =
            bindings.parent(id) !== null
                ? rule !== null && forms.device(sides, id, body, rule.place)
                : first.receiver === null && first.suspension === null && forms.callable(sides, id, body);
        if (matches && forms.excluded(bindings, headers) === null) {
            return true;
        }
    }
    const syntax = bindings.syntax();
    reports.report(
        Finding.plain(issueEXTERNAL02, syntax.span(bindings.nameNode(id)), syntax.span(bindings.nameNode(body))),
    );
    return false;
}

export function checkPairedBodies(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        const device = bindings.parent(id) !== null;
        const body = bindings.pairedBody(id, device);
        if (body !== null && !checkPairedBody(bindings, headers, id, body, reports) && reports.stopped()) {
            return false;
        }
    }
    return !reports.hasErrors();
}

export function compareForms(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const sides = new Sides(bindings, headers);
    let forms = new Forms(reports);
    for (let form = syntax.modules; form < syntax.formEnd(); form += 1) {
        forms.file(sides, form);
    }
    forms.mentioned(sides);
    const failed = forms.excluded(bindings, headers);
    if (failed !== null && !reports.stopped()) {
        return reports.report(move(failed));
    }
    return !reports.stopped();
}
