import { compact, written } from "../../names/bindings/selectors.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { issueATTR02 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { parameters } from "../../names/bindings/inputs.js";
import { bodyOf } from "../../names/bindings/locals.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { DeclaredType } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type owned, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt, unitLength } from "../../platform/strings.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import {
    attrClass,
    attrConstructor,
    attrField,
    attrFunction,
    attrMethod,
    attrParameter,
    attrRecord,
} from "../../source/facts.js";
import {
    Constructor,
    Contract,
    Field,
    ModuleConstant,
    Parameter,
    Routine,
    TypeAlias,
} from "../../syntax/nodes/declaration.js";
import { Arrow, Call, Construct } from "../../syntax/nodes/expression.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { Identifier, TextLiteral } from "../../syntax/nodes/production.js";
import { CaseTest, Local, Uninitialized } from "../../syntax/nodes/statement.js";
import { TypeSequence } from "../../syntax/nodes/type-syntax.js";
import {
    contractExternalClass,
    contractClass,
    contractInterface,
    sequenceRecord,
} from "../../syntax/tokens/declaration-roles.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { AttributeMember, AttributeSubject } from "../rows/attributes.js";

// Functions use the definition as their origin. A class and its fields use the written name.
export function subjectOf(bindings: Bindings, id: DeclarationId): AttributeSubject | null {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const data = syntax.production(site);
    const origin = new Origin(site, roleWritten);
    if (!is<Identifier>(syntax.production(bindings.nameNode(id)))) {
        return null;
    }
    const label = spelling(syntax, bindings.nameNode(id));
    if (is<Routine>(data)) {
        return new AttributeSubject(id, origin, attrFunction, label, null);
    }
    if (
        is<Contract>(data) &&
        (data.role.same(contractClass) || data.role.same(contractInterface) || data.role.same(contractExternalClass))
    ) {
        return new AttributeSubject(id, new Origin(bindings.nameNode(id), roleWritten), attrClass, label, null);
    }
    if (is<TypeAlias>(data)) {
        const shape = syntax.production(data.target.of(site));
        if (is<TypeSequence>(shape) && shape.role.same(sequenceRecord)) {
            return new AttributeSubject(id, origin, attrRecord, label, null);
        }
    }
    return null;
}

class Named implements ImplicitlyCopyable {
    readonly name: string;
    readonly subject: AttributeSubject;
    constructor(name: owned<string>, subject: AttributeSubject) {
        this.name = name;
        this.subject = subject;
    }
}

export function phrase(first: string, middle: string, last: string): string {
    let text = createText();
    appendText(text, first);
    appendText(text, middle);
    appendText(text, last);
    return finishText(text);
}

function classMember(bindings: Bindings, owner: string, id: DeclarationId, signature: boolean): Named | null {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const data = syntax.production(site);
    const name = bindings.nameNode(id);
    if (!signature && is<Routine>(data) && !is<Identifier>(syntax.production(data.name.of(site)))) {
        return null;
    }
    if (!is<Constructor | Routine | Field>(data)) {
        return null;
    }
    const origin = new Origin(is<Field>(data) ? name : site, roleWritten);
    const place = is<Field>(data) ? attrField : is<Constructor>(data) ? attrConstructor : attrMethod;
    const label = spelling(syntax, name);
    return new Named(label, new AttributeSubject(id, origin, place, phrase(owner, ".", label), null));
}

function entry(syntax: Syntax, subject: AttributeSubject, index: uint32): Named | null {
    const id = subject.origin.node;
    const data = syntax.production(id);
    const inputs = parameters(syntax, id);
    if (inputs !== null) {
        const param = syntax.child(id, inputs.first + index);
        const item = syntax.production(param);
        if (!is<Parameter>(item) || !is<Identifier>(syntax.production(item.name.of(param)))) {
            return null;
        }
        const name = spelling(syntax, item.name.of(param));
        const fieldName = phrase(subject.label, ".", name);
        return new Named(
            name,
            new AttributeSubject(
                subject.declaration,
                subject.origin,
                attrParameter,
                fieldName,
                new AttributeMember(name, index),
            ),
        );
    }
    if (!is<TypeAlias>(data)) {
        return null;
    }
    const field = syntax.child(data.target.of(id), index);
    const name = spelling(syntax, syntax.child(field, 0));
    const fieldName = phrase(subject.label, ".", name);
    return new Named(
        name,
        new AttributeSubject(
            subject.declaration,
            subject.origin,
            attrField,
            fieldName,
            new AttributeMember(name, null),
        ),
    );
}

// Edit distance using one row. Charge the work only when there is a miss.
function distance(have: string, want: string, syntax: Syntax, site: NodeId, reports: mut<Reports>): uint32 {
    const width = unitLength(have);
    const height = unitLength(want);
    let row = new Uint32Vector(width + 1);
    for (let x: uint32 = 0; x <= width; x += 1) {
        row.append(x);
    }
    for (let y: uint32 = 0; y < height; y += 1) {
        if (!reports.admitWork(chargePublication, width + 1, syntax.span(site))) {
            return 0;
        }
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
    if (is<Contract>(data)) {
        return data.members.count;
    }
    const inputs = parameters(syntax, site);
    if (inputs !== null) {
        return inputs.count;
    }
    return is<TypeAlias>(data) ? syntax.childCount(data.target.of(site)) : 0;
}

function named(bindings: Bindings, subject: AttributeSubject, position: uint32, signature: boolean): Named | null {
    if (!subject.place.same(attrClass)) {
        return entry(bindings.syntax(), subject, position);
    }
    return classMember(
        bindings,
        subject.label,
        bindings.declarationAt(subject.declaration.position + 1 + position),
        signature,
    );
}

function suggestion(bindings: Bindings, subject: AttributeSubject, site: NodeId, reports: mut<Reports>): string | null {
    const syntax = bindings.syntax();
    const wanted = spelling(syntax, site);
    const count = length(bindings, subject);
    let best: uint32 = 0xffff_ffff;
    let match: string | null = null;
    let available = createText();
    let shown: uint32 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        const candidate = named(bindings, subject, i, false);
        if (candidate === null) {
            continue;
        }
        if (shown < 3) {
            appendText(available, shown === 0 ? " Available names include " : ", ");
            appendText(available, candidate.name);
            shown += 1;
        }
        const cost = distance(candidate.name, wanted, syntax, site, reports);
        if (reports.stopped()) {
            return null;
        }
        if (cost < best) {
            best = cost;
            match = candidate.name;
        }
    }
    const relation =
        parameters(syntax, subject.origin.node) !== null ? " is not a parameter of " : " is not a member of ";
    const message = phrase(wanted, relation, subject.label);
    if (match === null) {
        return message;
    }
    const lengthA = unitLength(match);
    const lengthB = unitLength(wanted);
    if (best > (lengthA > lengthB ? lengthA : lengthB) / 3) {
        return phrase(message, ".", finishText(available));
    }
    return phrase(message, ". Did you mean ", phrase(match, "?", ""));
}

export function namedSubject(
    bindings: Bindings,
    subject: AttributeSubject,
    site: NodeId,
    reports: mut<Reports>,
): AttributeSubject | null {
    const syntax = bindings.syntax();
    const token = syntax.production(site);
    const wanted = is<TextLiteral>(token) ? compact(token.text) : spelling(syntax, site);
    const count = length(bindings, subject);
    if (!reports.admitWork(chargePublication, count, syntax.span(site))) {
        return null;
    }
    let found: AttributeSubject | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const candidate = named(bindings, subject, i, is<TextLiteral>(token));
        if (candidate === null) {
            continue;
        }
        if (is<TextLiteral>(token)) {
            const member = bindings.definition(candidate.subject.declaration);
            const form = syntax.production(member);
            if (
                !subject.place.same(attrClass) ||
                !is<Constructor | Routine>(form) ||
                written(syntax, member) !== wanted
            ) {
                continue;
            }
        } else if (candidate.name !== wanted) {
            continue;
        }
        if (found !== null) {
            const problem = phrase(wanted, " is ambiguous in ", subject.label);
            reports.report(Finding.hinted(issueATTR02, syntax.span(site), syntax.span(found.origin.node), problem));
            return null;
        }
        found = candidate.subject;
    }
    if (found !== null) {
        return found;
    }
    const reason = is<TextLiteral>(token)
        ? "No member has this signature"
        : suggestion(bindings, subject, site, reports);
    if (!reports.stopped()) {
        reports.report(Finding.hinted(issueATTR02, syntax.span(site), null, reason));
    }
    return null;
}

// Each range belongs to one source use. Stop before the body or initializer:
// its own reached operations decide which further names are selected.
function references(bindings: Bindings, links: mut<PairIndex>, owner: NodeId, start: NodeId, end: uint32): void {
    let next: uint32 = 0;
    for (let i = start.position; i < end; i += 1) {
        const target = bindings.typeTarget(new Id<Node>(i));
        if (!is<DeclaredType>(target)) {
            continue;
        }
        links.insert(owner.position, next, bindings.nameNode(target.owner).position);
        next += 1;
    }
}

function members(syntax: Syntax, links: mut<PairIndex>, site: NodeId, row: Contract): void {
    const owner = row.header.name.of(site);
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < row.members.count; i += 1) {
        const child = syntax.child(site, row.members.first + i);
        const member = syntax.production(child);
        if (is<Field>(member)) {
            links.insert(owner.position, next, member.name.of(child).position);
        } else if (row.role.same(contractInterface)) {
            links.insert(owner.position, next, child.position);
        } else {
            continue;
        }
        next += 1;
    }
}

export function subjectLinks(bindings: Bindings): PairIndex {
    const syntax = bindings.syntax();
    let links = new PairIndex();
    for (let i: uint32 = 0; i < syntax.count(); i += 1) {
        const site = new Id<Node>(i);
        const row = syntax.production(site);
        if (is<Contract>(row)) {
            members(syntax, links, site, row);
        } else if (is<TypeAlias>(row)) {
            // An export points to the name. Its requests belong to the definition.
            links.insert(row.name.of(site).position, 0, i);
            references(bindings, links, site, row.target.of(site), syntax.subtreeEnd(site));
        } else if (is<Field>(row)) {
            references(bindings, links, row.name.of(site), row.annotation.of(site), syntax.subtreeEnd(site));
        } else if (is<Routine | Constructor | Arrow>(row)) {
            const body = is<Arrow>(row) ? row.body.of(site) : bodyOf(syntax, site);
            references(bindings, links, site, site, body === null ? syntax.subtreeEnd(site) : body.position);
        } else {
            const part = is<ModuleConstant>(row)
                ? row.annotation
                : is<Local>(row)
                  ? row.annotation
                  : is<Uninitialized>(row)
                    ? row.annotation
                    : is<Call>(row)
                      ? row.typeArguments
                      : is<Construct>(row)
                        ? row.target
                        : is<CaseTest>(row)
                          ? row.type
                          : null;
            if (part === null) {
                continue;
            }
            const root = part.of(site);
            // An uninitialized declaration emits no operation. Its writes name the slot.
            const owner = is<Uninitialized>(row) ? row.name.of(site) : site;
            references(bindings, links, owner, root, syntax.subtreeEnd(root));
        }
    }
    return move(links);
}
