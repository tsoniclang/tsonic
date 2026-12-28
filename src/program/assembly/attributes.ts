import { Origin, roleWritten } from "../../core/storage/origin.js";
import { issueATTR01, issueATTR02, issueATTR03 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { attrAlign, attrCname, attrInline, CoreDeclaration, type CoreMarker } from "../../names/declarations/core.js";
import { nameId, spelling } from "../../names/declarations/declaration.js";
import { Family } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt, unitLength } from "../../platform/strings.js";
import { attrClass, attrConstructor, attrFunction, attrMethod, attrRecord } from "../../source/facts.js";
import { ArrayLiteral, Call, FieldValue, RecordLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { kindString, kindUInt32 } from "../../types/domains/domains.js";
import { Scalar } from "../../types/domains/value.js";
import { Attribute, Attributes, type AttributeSubject } from "../rows/attributes.js";
import type { ProgramRows } from "../rows/program.js";
import { Arguments, Match } from "./arguments.js";
import { namedSubject, phrase, subjectLinks, subjectOf } from "./subjects.js";

function symbol(text: string): boolean {
    const size = unitLength(text);
    for (let i: uint32 = 0; i < size; i += 1) {
        const unit = scalarAt(text, i);
        if (unit === null) return false;
        if (unit === 95 || (unit >= 65 && unit <= 90) || (unit >= 97 && unit <= 122)) continue;
        if (i === 0 || unit < 48 || unit > 57) return false;
    }
    return size !== 0;
}

function valid(value: string | Scalar, core: CoreMarker): boolean {
    if (is<string>(value)) return !core.same(attrCname) || symbol(value);
    const bytes = value.bits.low;
    return bytes !== 0 && (bytes & (bytes - 1)) === 0;
}

function permits(bindings: Bindings, target: AttributeSubject, core: CoreMarker): boolean {
    if (core.same(attrAlign)) return target.place.same(attrClass) || target.place.same(attrRecord);
    if (core.same(attrInline)) return target.place.same(attrFunction) || target.place.same(attrMethod);
    if (!core.same(attrCname)) return true;
    if (!target.place.same(attrFunction) || bindings.template(target.origin.node)) return false;
    const name = bindings.nameNode(target.declaration);
    const family = bindings.family(nameId(bindings.syntax(), name));
    return family !== null && family.count() === 1;
}

function permittedPlaces(core: CoreMarker): string {
    if (core.same(attrInline)) return "inline can stand before a function or method";
    if (core.same(attrAlign)) return "align can stand before a class or record";
    return "cname needs a single function without type parameters";
}

function samePlace(earlier: Attribute, subject: AttributeSubject): boolean {
    return earlier.declaration.same(subject.declaration) && earlier.place.same(subject.place) && earlier.member === subject.member;
}

class Directives {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly values: borrow<Arguments, values>;
    private reports: mut<Reports, reports>;
    private attributes: mut<Attributes, attributes>;

    constructor(bindings: Bindings, values: Arguments, reports: mut<Reports>, attributes: mut<Attributes>) {
        this.bindings = bindings;
        this.values = values;
        this.reports = reports;
        this.attributes = attributes;
    }

    private refuse(this: mut<Directives>, node: NodeId, related: NodeId | null, reason: string): boolean {
        const syntax = this.bindings.syntax();
        this.reports.report(Finding.hinted(issueATTR02, syntax.span(node), related === null ? null : syntax.span(related), reason));
        return false;
    }

    private publish(this: mut<Directives>, target: AttributeSubject, node: NodeId, core: CoreMarker | null, match: Match): boolean {
        const syntax = this.bindings.syntax();
        const site = new Origin(node, roleWritten);
        const count = this.attributes.count();
        if (!this.reports.admitWork(chargePublication, count, syntax.span(node))) return false;
        const inputs = this.attributes.addInputs(match.supplied);
        const request = new Attribute(target, site, match.id, core, inputs);
        for (let i: uint32 = 0; i < count; i += 1) {
            const prior: Attribute = this.attributes.at(i);
            if (prior.library !== request.library || prior.marker !== request.marker) continue;
            if (!match.repeatable && samePlace(prior, target)) {
                return this.refuse(node, prior.site.node, phrase(request.marker, " is given twice on ", target.label));
            }
            if (core !== null && core.same(attrCname) && this.attributes.text(prior) === this.attributes.text(request)) {
                this.reports.report(Finding.plain(issueATTR03, syntax.span(node), syntax.span(prior.site.node)));
                return false;
            }
        }
        this.attributes.add(request);
        return true;
    }

    private coreRequest(this: mut<Directives>, target: AttributeSubject, node: NodeId, core: CoreMarker): boolean {
        const syntax = this.bindings.syntax();
        const call = syntax.production(node);
        if (!permits(this.bindings, target, core)) return this.refuse(node, null, permittedPlaces(core));
        let match = new Match(core.name, false);
        if (core.same(attrInline)) {
            if (is<Call>(call)) return this.refuse(node, null, "Write inline without parentheses");
            return this.publish(target, node, core, match);
        }
        if (!is<Call>(call) || call.inputs.count !== 1) {
            this.reports.report(Finding.plain(issueATTR03, syntax.span(node), null));
            return false;
        }
        const site = syntax.child(node, call.inputs.first);
        const value = this.values.value(site, core.same(attrAlign) ? kindUInt32 : kindString);
        if (value === null || !valid(value, core)) {
            this.reports.report(Finding.plain(issueATTR03, syntax.span(site), null));
            return false;
        }
        match.add("", site, value);
        return this.publish(target, node, core, match);
    }

    private request(this: mut<Directives>, subject: AttributeSubject, node: NodeId): boolean {
        const data = this.bindings.syntax().production(node);
        if (is<Call>(data) && data.typeArguments !== null) return this.refuse(node, null, "A marker has no type arguments");
        const name = is<Call>(data) ? data.callee.of(node) : node;
        const value = this.bindings.attributeValue(name);
        if (is<CoreDeclaration>(value)) {
            const core = value.marker();
            return core !== null ? this.coreRequest(subject, node, core) : this.refuse(node, null, "This name does not describe an attribute");
        }
        if (!is<Family>(value)) return this.refuse(node, null, "Use a language marker or an imported attribute");
        const match = this.values.choose(node, subject.place, value, this.reports);
        return match !== null && this.publish(subject, node, null, match);
    }

    // Only the last element on a method or constructor can name its written parameters.
    private last(this: mut<Directives>, subject: AttributeSubject, node: NodeId): boolean {
        const data = this.bindings.syntax().production(node);
        if (!is<RecordLiteral>(data)) return this.request(subject, node);
        if (!subject.place.same(attrMethod) && !subject.place.same(attrConstructor)) {
            return this.refuse(node, null, "Only a method or constructor has parameters here");
        }
        return this.members(subject, node, data);
    }

    private member(this: mut<Directives>, subject: AttributeSubject, node: NodeId): boolean {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        if (!is<ArrayLiteral>(data)) return this.last(subject, node);
        const list = data.elements;
        if (list.count === 0) return this.refuse(node, null, "Supply at least one marker for this name");
        for (let i: uint32 = 0; i < list.count; i += 1) {
            const element = this.bindings.syntax().child(node, list.first + i);
            if (i + 1 === list.count) return this.last(subject, element);
            if (!this.request(subject, element)) return false;
        }
        return true;
    }

    private members(this: mut<Directives>, subject: AttributeSubject, node: NodeId, object: RecordLiteral): boolean {
        const fields = object.fields;
        if (fields.count === 0) return this.refuse(node, null, "Give at least one member or parameter");
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const syntax = this.bindings.syntax();
            const site = syntax.child(node, fields.first + i);
            const field = syntax.production(site);
            if (!is<FieldValue>(field)) return this.refuse(site, null, "List the members individually without a spread");
            const name = field.name.of(site);
            if (!is<Identifier>(syntax.production(name))) return this.refuse(name, null, "Use a written name for the member or parameter");
            for (let j: uint32 = 0; j < i; j += 1) {
                const earlier = syntax.child(node, fields.first + j);
                const prior = syntax.child(earlier, 0);
                if (spelling(syntax, prior) === spelling(syntax, name)) {
                    const reason = phrase(spelling(syntax, name), " is given twice on ", subject.label);
                    return this.refuse(name, prior, reason);
                }
            }
            const target = namedSubject(this.bindings, subject, name, this.reports);
            if (target === null || !this.member(target, field.value.of(site))) return false;
        }
        return true;
    }

    private read(this: mut<Directives>, subject: AttributeSubject, node: NodeId): boolean {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        if (!is<Call>(data) || data.typeArguments !== null || data.inputs.count === 0) return this.refuse(node, null, "Supply at least one attribute to attr");
        const head = this.bindings.attributeValue(data.callee.of(node));
        if (!is<CoreDeclaration>(head) || !head.isDirective()) return this.refuse(node, null, "This name does not refer to the language directive attr");
        for (let i: uint32 = 0; i < data.inputs.count; i += 1) {
            const argument = this.bindings.syntax().child(node, data.inputs.first + i);
            const marker = this.bindings.syntax().production(argument);
            if (is<RecordLiteral>(marker) && i + 1 === data.inputs.count) return this.members(subject, argument, marker);
            if (!this.request(subject, argument)) return false;
        }
        return true;
    }

    // A module call is always a directive. Its declaration must be the first following non-call item.
    file(this: mut<Directives>, file: uint32): boolean {
        const root = this.bindings.syntax().file(file).root();
        const count = this.bindings.syntax().childCount(root);
        let position = this.bindings.syntax().firstDefinition(file);
        const end = this.bindings.syntax().firstDefinition(file + 1);
        for (let i: uint32 = 0; i < count; i += 1) {
            const syntax = this.bindings.syntax();
            const node = syntax.child(root, i);
            if (!is<Call>(syntax.production(node))) continue;
            const first = i;
            while (i < count && is<Call>(syntax.production(syntax.child(root, i)))) i += 1;
            const next = i === count ? null : syntax.child(root, i);
            while (position < end && next !== null && syntax.definition(position).position < next.position) position += 1;
            const subject = next === null || position === end || !syntax.definition(position).same(next)
                ? null : subjectOf(this.bindings, this.bindings.declarationAt(position));
            if (subject === null) {
                this.reports.report(Finding.plain(issueATTR01, syntax.span(node), null));
                return false;
            }
            for (let j = first; j < i; j += 1) {
                const directive = this.bindings.syntax().child(root, j);
                if (!this.read(subject, directive)) return false;
            }
        }
        return true;
    }
}

export function checkedAttributes(bindings: Bindings, rows: ProgramRows, reports: mut<Reports>): Attributes | null {
    const values = new Arguments(bindings, rows);
    let attributes = new Attributes();
    let directives = new Directives(bindings, values, reports, attributes);
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < syntax.modules; i += 1) {
        if (!directives.file(i)) return null;
    }
    if (attributes.count() !== 0) attributes.link(subjectLinks(bindings));
    return move(attributes);
}
