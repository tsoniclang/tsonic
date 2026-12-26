import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { issueATTR02 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt, unitLength } from "../../platform/strings.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { attrClass, attrConstructor, attrField, attrFunction, attrMethod, attrParameter, attrRecord } from "../../source/facts.js";
import { Constructor, Contract, Field, Parameter, Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { TypeSequence } from "../../syntax/nodes/type-syntax.js";
import { contractClass, sequenceRecord } from "../../syntax/tokens/declaration-roles.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { AttributeSubject } from "../rows/attributes.js";

// Functions use the definition as their origin. A class and its fields use the written name.
export function subjectOf(bindings: Bindings, id: DeclarationId): AttributeSubject | null {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const data = syntax.production(site);
    const origin = new Origin(site, roleWritten);
    if (is<Routine>(data) && data.body !== null) return new AttributeSubject(id, origin, attrFunction, "", null);
    if (is<Contract>(data) && data.role.same(contractClass)) {
        return new AttributeSubject(id, new Origin(bindings.nameNode(id), roleWritten), attrClass, "", null);
    }
    if (is<TypeAlias>(data)) {
        const shape = syntax.production(data.target.of(site));
        if (is<TypeSequence>(shape) && shape.role.same(sequenceRecord)) return new AttributeSubject(id, origin, attrRecord, "", null);
    }
    return null;
}

class Named implements ImplicitlyCopyable {
    readonly name: string;
    readonly subject: AttributeSubject;
    constructor(name: string, subject: AttributeSubject) {
        this.name = name;
        this.subject = subject;
    }
}

function classMember(bindings: Bindings, id: DeclarationId): Named | null {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const data = syntax.production(site);
    const name = bindings.nameNode(id);
    if (is<Routine>(data) && !is<Identifier>(syntax.production(data.name.of(site)))) return null;
    if (!is<Constructor | Routine | Field>(data)) return null;
    const origin = new Origin(is<Field>(data) ? name : site, roleWritten);
    const place = is<Field>(data) ? attrField : is<Constructor>(data) ? attrConstructor : attrMethod;
    return new Named(spelling(syntax, name), new AttributeSubject(id, origin, place, "", null));
}

function entry(syntax: Syntax, subject: AttributeSubject, index: uint32): Named | null {
    const id = subject.origin.node;
    const data = syntax.production(id);
    if (is<Routine>(data)) {
        const param = syntax.child(id, data.parameters.inputs.first + index);
        const item = syntax.production(param);
        if (!is<Parameter>(item) || !is<Identifier>(syntax.production(item.name.of(param)))) return null;
        const name = spelling(syntax, item.name.of(param));
        return new Named(name, new AttributeSubject(subject.declaration, subject.origin, attrParameter, name, index));
    }
    if (!is<TypeAlias>(data)) return null;
    const field = syntax.child(data.target.of(id), index);
    const name = spelling(syntax, syntax.child(field, 0));
    return new Named(name, new AttributeSubject(subject.declaration, subject.origin, attrField, name, null));
}

// Edit distance using one row. Charge the work only when there is a miss.
function distance(have: string, want: string, syntax: Syntax, site: NodeId, reports: mut<Reports>): uint32 {
    const width = unitLength(have);
    const height = unitLength(want);
    let row = new Uint32Vector(width + 1);
    for (let x: uint32 = 0; x <= width; x += 1) row.append(x);
    for (let y: uint32 = 0; y < height; y += 1) {
        if (!reports.admitWork(chargePublication, width + 1, syntax.span(site))) return 0;
        let diagonal = y;
        row.replace(0, y + 1);
        for (let x: uint32 = 0; x < width; x += 1) {
            const before = row.at(x + 1);
            const left = row.at(x);
            const inserted = before < left ? before + 1 : left + 1;
            const changed = (scalarAt(have, x) ?? 0) === (scalarAt(want, y) ?? 0) ? diagonal : diagonal + 1;
            row.replace(x + 1, changed < inserted ? changed : inserted);
            diagonal = before;
        }
    }
    return row.at(width);
}

function length(bindings: Bindings, subject: AttributeSubject): uint32 {
    const site = bindings.definition(subject.declaration);
    const syntax = bindings.syntax();
    const data = syntax.production(site);
    if (is<Contract>(data)) return data.members.count;
    if (is<Routine>(data)) return data.parameters.inputs.count;
    return is<TypeAlias>(data) ? syntax.childCount(data.target.of(site)) : 0;
}

function named(bindings: Bindings, subject: AttributeSubject, position: uint32): Named | null {
    if (!subject.place.same(attrClass)) return entry(bindings.syntax(), subject, position);
    return classMember(bindings, bindings.declarationAt(subject.declaration.position + 1 + position));
}

function suggestion(bindings: Bindings, subject: AttributeSubject, site: NodeId, reports: mut<Reports>): string | null {
    const syntax = bindings.syntax();
    const wanted = spelling(syntax, site);
    const count = length(bindings, subject);
    let best: uint32 = 0xffff_ffff;
    let match: string | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const candidate = named(bindings, subject, i);
        if (candidate === null) continue;
        const cost = distance(candidate.name, wanted, syntax, site, reports);
        if (reports.stopped()) return null;
        if (cost < best) {
            best = cost;
            match = candidate.name;
        }
    }
    if (match === null) return null;
    let text = createText();
    appendText(text, "Did you mean ");
    appendText(text, match);
    appendText(text, "?");
    return finishText(text);
}

export function namedSubject(bindings: Bindings, subject: AttributeSubject, site: NodeId, reports: mut<Reports>): AttributeSubject | null {
    const syntax = bindings.syntax();
    const wanted = spelling(syntax, site);
    const count = length(bindings, subject);
    if (!reports.admitWork(chargePublication, count, syntax.span(site))) return null;
    let found: AttributeSubject | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const candidate = named(bindings, subject, i);
        if (candidate === null || candidate.name !== wanted) continue;
        if (found !== null) {
            reports.report(Finding.plain(issueATTR02, syntax.span(site), syntax.span(found.origin.node)));
            return null;
        }
        found = candidate.subject;
    }
    if (found !== null) return found;
    const reason = suggestion(bindings, subject, site, reports);
    if (!reports.stopped()) reports.report(Finding.hinted(issueATTR02, syntax.span(site), null, reason));
    return null;
}
