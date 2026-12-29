import { bindSlash } from "../../signatures/descriptions/slash.js";
import { bindGraph } from "../../signatures/descriptions/graph.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Contract, Routine } from "../../syntax/nodes/declaration.js";
import { contractClass } from "../../syntax/tokens/declaration-roles.js";
// Bind each marker to a declaration and an optional member or parameter once.
// Signature evidence is consumed immediately. Other marker arguments may need evaluated constants.
import { issueATTR01, issueATTR02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { attrNative, CoreDeclaration } from "../../names/declarations/core.js";
import { spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import { attrConstructor, attrMethod } from "../../source/facts.js";
import { ArrayLiteral, Call, FieldValue, RecordLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier, TextLiteral } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { AttributeSubject } from "../rows/attributes.js";
import { namedSubject, phrase, subjectOf } from "./subjects.js";

function fieldName(syntax: Syntax, node: NodeId): string {
    const token = syntax.production(node);
    return is<TextLiteral>(token) ? token.text : spelling(syntax, node);
}

export class Request implements ImplicitlyCopyable {
    readonly subject: AttributeSubject;
    readonly node: NodeId;
    constructor(subject: AttributeSubject, node: NodeId) {
        this.subject = subject;
        this.node = node;
    }
}

export class Requests {
    early: List<Request>;
    late: List<Request>;

    constructor() {
        this.early = createList<Request>();
        this.late = createList<Request>();
    }
}

class Reader {
    private readonly bindings: borrow<Bindings, bindings>;
    private reports: mut<Reports, reports>;
    private requests: mut<Requests, requests>;

    constructor(bindings: Bindings, reports: mut<Reports>, requests: mut<Requests>) {
        this.bindings = bindings;
        this.reports = reports;
        this.requests = requests;
    }

    private refuse(this: mut<Reader>, node: NodeId, related: NodeId | null, reason: string): boolean {
        const syntax = this.bindings.syntax();
        this.reports.report(
            Finding.hinted(issueATTR02, syntax.span(node), related === null ? null : syntax.span(related), reason),
        );
        return false;
    }

    private request(this: mut<Reader>, subject: AttributeSubject, node: NodeId): boolean {
        const data = this.bindings.syntax().production(node);
        const name = is<Call>(data) ? data.callee.of(node) : node;
        const value = this.bindings.attributeValue(name);
        const marker = is<CoreDeclaration>(value) ? value.marker() : null;
        if (marker !== null && marker.same(attrNative)) {
            appendRow(this.requests.early, new Request(subject, node));
        } else {
            const owner = this.bindings.parent(subject.declaration) ?? subject.declaration;
            const site = this.bindings.definition(owner);
            const top = this.bindings.syntax().production(site);
            if ((is<Routine>(top) && top.body === null) || (is<Contract>(top) && !top.role.same(contractClass))) {
                this.reports.report(
                    Finding.plain(issueATTR01, this.bindings.syntax().span(node), this.bindings.syntax().span(site)),
                );
                return false;
            }
            appendRow(this.requests.late, new Request(subject, node));
        }
        return true;
    }

    // Only the last element on a method or constructor can name its written parameters.
    private last(this: mut<Reader>, subject: AttributeSubject, node: NodeId): boolean {
        const data = this.bindings.syntax().production(node);
        if (!is<RecordLiteral>(data)) {
            return this.request(subject, node);
        }
        if (!subject.place.same(attrMethod) && !subject.place.same(attrConstructor)) {
            return this.refuse(node, null, "Only a method or constructor has parameters here");
        }
        return this.members(subject, node, data);
    }

    private member(this: mut<Reader>, subject: AttributeSubject, node: NodeId): boolean {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        if (!is<ArrayLiteral>(data)) {
            return this.last(subject, node);
        }
        const list = data.elements;
        if (list.count === 0) {
            return this.refuse(node, null, "Supply at least one marker for this name");
        }
        for (let i: uint32 = 0; i < list.count; i += 1) {
            const element = this.bindings.syntax().child(node, list.first + i);
            if (i + 1 === list.count) {
                return this.last(subject, element);
            }
            if (!this.request(subject, element)) {
                return false;
            }
        }
        return true;
    }

    private members(this: mut<Reader>, subject: AttributeSubject, node: NodeId, object: RecordLiteral): boolean {
        const fields = object.fields;
        if (fields.count === 0) {
            return this.refuse(node, null, "Give at least one member or parameter");
        }
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const syntax = this.bindings.syntax();
            const site = syntax.child(node, fields.first + i);
            const field = syntax.production(site);
            if (!is<FieldValue>(field)) {
                return this.refuse(site, null, "List the members individually without a spread");
            }
            const name = field.name.of(site);
            if (!is<Identifier | TextLiteral>(syntax.production(name))) {
                return this.refuse(name, null, "Use a written name for the member or parameter");
            }
            for (let j: uint32 = 0; j < i; j += 1) {
                const earlier = syntax.child(node, fields.first + j);
                const prior = syntax.child(earlier, 0);
                if (fieldName(syntax, prior) === fieldName(syntax, name)) {
                    const reason = phrase(fieldName(syntax, name), " is given twice on ", subject.label);
                    return this.refuse(name, prior, reason);
                }
            }
            const target = namedSubject(this.bindings, subject, name, this.reports);
            if (target === null || !this.member(target, field.value.of(site))) {
                return false;
            }
        }
        return true;
    }

    private read(this: mut<Reader>, subject: AttributeSubject, node: NodeId): boolean {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        if (!is<Call>(data) || data.typeArguments !== null || data.inputs.count === 0) {
            return this.refuse(node, null, "Supply at least one attribute to attr");
        }
        const head = this.bindings.attributeValue(data.callee.of(node));
        if (!is<CoreDeclaration>(head) || !head.isDirective()) {
            return this.refuse(node, null, "This name does not refer to the language directive attr");
        }
        for (let i: uint32 = 0; i < data.inputs.count; i += 1) {
            const argument = this.bindings.syntax().child(node, data.inputs.first + i);
            const marker = this.bindings.syntax().production(argument);
            if (is<RecordLiteral>(marker) && i + 1 === data.inputs.count) {
                return this.members(subject, argument, marker);
            }
            if (!this.request(subject, argument)) {
                return false;
            }
        }
        return true;
    }

    // A module call is always a directive. Its declaration must be the first following non-call item.
    file(this: mut<Reader>, file: uint32): boolean {
        const root = this.bindings.syntax().file(file).root();
        const count = this.bindings.syntax().childCount(root);
        let position = this.bindings.syntax().firstDefinition(file);
        const end = this.bindings.syntax().firstDefinition(file + 1);
        for (let i: uint32 = 0; i < count; i += 1) {
            const syntax = this.bindings.syntax();
            const node = syntax.child(root, i);
            if (!is<Call>(syntax.production(node))) {
                continue;
            }
            const first = i;
            while (i < count && is<Call>(syntax.production(syntax.child(root, i)))) {
                i += 1;
            }
            const next = i === count ? null : syntax.child(root, i);
            while (position < end && next !== null && syntax.definition(position).position < next.position) {
                position += 1;
            }
            const subject =
                next === null || position === end || !syntax.definition(position).same(next)
                    ? null
                    : subjectOf(this.bindings, this.bindings.declarationAt(position));
            if (subject === null) {
                this.reports.report(Finding.plain(issueATTR01, syntax.span(node), null));
                return false;
            }
            for (let j = first; j < i; j += 1) {
                const directive = this.bindings.syntax().child(root, j);
                if (!this.read(subject, directive)) {
                    return false;
                }
            }
        }
        return true;
    }
}

export function bindRequests(bindings: mut<Bindings>, headers: Headers, reports: mut<Reports>): boolean {
    const graph = bindGraph(bindings, headers, reports);
    return !reports.stopped() && bindSlash(bindings, headers, reports) && graph;
}

export function requestsOf(bindings: Bindings, reports: mut<Reports>): Requests | null {
    let requests = new Requests();
    let reader = new Reader(bindings, reports, requests);
    for (let i: uint32 = 0; i < bindings.syntax().modules; i += 1) {
        if (!reader.file(i)) {
            return null;
        }
    }
    return move(requests);
}
