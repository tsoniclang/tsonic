import { Origin, roleWritten } from "../../core/storage/origin.js";
import { issueATTR02, issueATTR03 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { validAlignment } from "../../core/storage/packed.js";
import {
    attrAlign,
    attrPacked,
    attrCname,
    attrInline,
    CoreDeclaration,
    type CoreMarker,
} from "../../names/declarations/core.js";
import { nameId } from "../../names/declarations/declaration.js";
import { Family } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt, unitLength } from "../../platform/strings.js";
import { attrClass, attrFunction, attrMethod, attrRecord } from "../../source/facts.js";
import { Call } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { Request } from "./requests.js";
import { kindString, kindUInt32 } from "../../types/domains/domains.js";
import { Scalar } from "../../types/domains/value.js";
import { Attribute, Attributes, type AttributeSubject } from "../rows/attributes.js";
import type { ProgramRows } from "../rows/program.js";
import { Arguments, Match } from "./arguments.js";
import { phrase, subjectLinks } from "./subjects.js";

function symbol(text: string): boolean {
    const size = unitLength(text);
    for (let i: uint32 = 0; i < size; i += 1) {
        const unit = scalarAt(text, i);
        if (unit === null) {
            return false;
        }
        if (unit === 95 || (unit >= 65 && unit <= 90) || (unit >= 97 && unit <= 122)) {
            continue;
        }
        if (i === 0 || unit < 48 || unit > 57) {
            return false;
        }
    }
    return size !== 0;
}

function valid(value: string | Scalar, core: CoreMarker): boolean {
    if (is<string>(value)) {
        return !core.same(attrCname) || symbol(value);
    }
    return validAlignment(value.bits.word3);
}

function permits(bindings: Bindings, target: AttributeSubject, core: CoreMarker): boolean {
    if (core.same(attrPacked)) {
        return target.place.same(attrClass);
    }
    if (core.same(attrAlign)) {
        return target.place.same(attrClass) || target.place.same(attrRecord);
    }
    if (core.same(attrInline)) {
        return target.place.same(attrFunction) || target.place.same(attrMethod);
    }
    if (!core.same(attrCname)) {
        return true;
    }
    if (!target.place.same(attrFunction) || bindings.template(target.origin.node)) {
        return false;
    }
    const name = bindings.nameNode(target.declaration);
    const family = bindings.family(nameId(bindings.syntax(), name));
    return family !== null && family.count() === 1;
}

function permittedPlaces(core: CoreMarker): string {
    if (core.same(attrInline)) {
        return "inline can stand before a function or method";
    }
    if (core.same(attrPacked)) {
        return "Use a Plain value class for packed storage. Records cannot be packed";
    }
    if (core.same(attrAlign)) {
        return "align can stand before a class or record";
    }
    return "cname needs a single function without type parameters";
}

function samePlace(earlier: Attribute, subject: AttributeSubject): boolean {
    return (
        earlier.declaration.same(subject.declaration) &&
        earlier.place.same(subject.place) &&
        earlier.member === subject.member
    );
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
        this.reports.report(
            Finding.hinted(issueATTR02, syntax.span(node), related === null ? null : syntax.span(related), reason),
        );
        return false;
    }

    private publish(
        this: mut<Directives>,
        target: AttributeSubject,
        node: NodeId,
        core: CoreMarker | null,
        match: Match,
    ): boolean {
        const syntax = this.bindings.syntax();
        const site = new Origin(node, roleWritten);
        const count = this.attributes.count();
        if (!this.reports.admitWork(chargePublication, count, syntax.span(node))) {
            return false;
        }
        const inputs = this.attributes.addInputs(match.supplied);
        const request = new Attribute(target, site, match.id, core, inputs);
        for (let i: uint32 = 0; i < count; i += 1) {
            const prior: Attribute = this.attributes.at(i);
            if (prior.library !== request.library || prior.marker !== request.marker) {
                continue;
            }
            if (!match.repeatable && samePlace(prior, target)) {
                return this.refuse(node, prior.site.node, phrase(request.marker, " is given twice on ", target.label));
            }
            if (
                core !== null &&
                core.same(attrCname) &&
                this.attributes.text(prior) === this.attributes.text(request)
            ) {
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
        if (!permits(this.bindings, target, core)) {
            return this.refuse(node, null, permittedPlaces(core));
        }
        let match = new Match(core.name, false);
        if (core.same(attrInline)) {
            if (is<Call>(call)) {
                return this.refuse(node, null, "Write inline without parentheses");
            }
            return this.publish(target, node, core, match);
        }
        if (!is<Call>(call) || call.inputs.count !== 1) {
            this.reports.report(Finding.plain(issueATTR03, syntax.span(node), null));
            return false;
        }
        const site = syntax.child(node, call.inputs.first);
        const value = this.values.value(site, core.same(attrAlign) || core.same(attrPacked) ? kindUInt32 : kindString);
        if (value === null || !valid(value, core)) {
            this.reports.report(Finding.plain(issueATTR03, syntax.span(site), null));
            return false;
        }
        match.add("", site, value);
        return this.publish(target, node, core, match);
    }

    request(this: mut<Directives>, subject: AttributeSubject, node: NodeId): boolean {
        const data = this.bindings.syntax().production(node);
        if (is<Call>(data) && data.typeArguments !== null) {
            return this.refuse(node, null, "A marker has no type arguments");
        }
        const name = is<Call>(data) ? data.callee.of(node) : node;
        const value = this.bindings.attributeValue(name);
        if (is<CoreDeclaration>(value)) {
            const core = value.marker();
            return core !== null
                ? this.coreRequest(subject, node, core)
                : this.refuse(node, null, "This name does not describe an attribute");
        }
        if (!is<Family>(value)) {
            return this.refuse(node, null, "Use a language marker or an imported attribute");
        }
        const match = this.values.choose(node, subject.place, value, this.reports);
        return match !== null && this.publish(subject, node, null, match);
    }
}

export function checkedAttributes(
    bindings: Bindings,
    rows: ProgramRows,
    requests: List<Request>,
    reports: mut<Reports>,
): Attributes | null {
    const values = new Arguments(bindings, rows);
    let attributes = new Attributes();
    let directives = new Directives(bindings, values, reports, attributes);
    for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
        const request = rowAt(requests, i);
        if (!directives.request(request.subject, request.node)) {
            return null;
        }
    }
    if (attributes.count() !== 0) {
        attributes.link(subjectLinks(bindings));
    }
    return move(attributes);
}
