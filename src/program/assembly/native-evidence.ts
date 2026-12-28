// Read authored evidence into the same typed statements as the platform reader.
import { issueATTR03, issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { is, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { SourceText } from "../../platform/text.js";
import { AllowedNumber, AllowedText, AllowedTruth, ByteCount, calledNever, callTimeNamed,
    type Fact, factNamed, requiresNamed, Statement, type Subject, subjectInput, subjectReceiver, subjectResult, subjectType, subjectWhole,
    threadNamed, writesNamed } from "../../source/facts.js";
import type { Item } from "../../source/items.js";
import { ArrayLiteral, Call, FieldValue, Member, RecordLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier, TextLiteral } from "../../syntax/nodes/production.js";
import { falseLiteral, integerLiteral, Literal, trueLiteral } from "../../syntax/tokens/leaves.js";
import type { Syntax } from "../../syntax/tree/tree.js";

class Part implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly position: uint32;
    constructor(subject: Subject, position: uint32) {
        this.subject = subject;
        this.position = position;
    }
}

function stringAt(syntax: Syntax, site: NodeId): string | null {
    const value = syntax.production(site);
    return is<TextLiteral>(value) ? value.text : null;
}

function flag(syntax: Syntax, site: NodeId): boolean | null {
    const value = syntax.production(site);
    if (!is<Literal>(value)) return null;
    if (value.same(trueLiteral)) return true;
    return value.same(falseLiteral) ? false : null;
}

function digits(syntax: Syntax, site: NodeId): string {
    const span = syntax.span(site);
    return syntax.fileOf(site).parsed.unit().text().slice(span.start(), span.end()) ?? "";
}

function one(syntax: Syntax, node: NodeId, key: string): NodeId | null {
    const object = syntax.production(node);
    if (!is<RecordLiteral>(object) || object.fields.count !== 1) return null;
    const site = syntax.child(node, object.fields.first);
    const field = syntax.production(site);
    if (!is<FieldValue>(field)) return null;
    const name = field.name.of(site);
    if (!is<Identifier>(syntax.production(name)) || spelling(syntax, name) !== key) return null;
    return field.value.of(site);
}

function scalar(syntax: Syntax, key: string, site: NodeId): Fact | null {
    const text = stringAt(syntax, site);
    if (key === "sendable" || key === "shareable" || key === "markerSite" || key === "markerNamed" || key === "markerRepeatable") return null;
    if (key === "thread") {
        const input = one(syntax, site, "input");
        if (input === null) return text === null || text === "input" ? null : threadNamed(text, 0);
        const slot = ByteCount.read(new SourceText(digits(syntax, input), 0));
        return slot === null ? null : threadNamed("input", slot.position);
    }
    if (key === "byteCount") {
        const token = syntax.production(site);
        return is<Literal>(token) && token.same(integerLiteral) ? factNamed(key, digits(syntax, site)) : null;
    }
    if (key === "foreignSymbol" || key === "foreignArchive" || key === "nativeError") return null;
    if (key === "device" || key === "encoded" || key === "devicePlace" || key === "fixed" || key === "identity"
        || key === "equality" || key === "keeps" || key === "reenters" || key === "ends"
        || key === "fails" || key === "failslater" || key === "failsclose") {
        const logical = flag(syntax, site);
        return logical === null ? null : factNamed(key, logical ? "yes" : "no");
    }
    return text === null ? null : factNamed(key, text);
}

function element(syntax: Syntax, key: string, site: NodeId): Fact | null {
    const text = stringAt(syntax, site);
    if (key === "calls") return text === null || text === "never" ? null : callTimeNamed(text);
    if (text !== null) return new AllowedText(text);
    const logical = flag(syntax, site);
    if (logical !== null) return new AllowedTruth(logical);
    return AllowedNumber.read(digits(syntax, site));
}

export class Evidence {
    private readonly syntax: borrow<Syntax, syntax>;
    private reports: mut<Reports, reports>;
    private item: mut<Item, item>;
    binding: NodeId | null;
    private whole: NodeId | null;

    constructor(syntax: Syntax, reports: mut<Reports>, item: mut<Item>) {
        this.syntax = syntax;
        this.item = item;
        this.reports = reports;
        this.binding = null;
        this.whole = null;
    }

    private refuse(this: mut<Evidence>, site: NodeId): boolean {
        this.reports.report(Finding.plain(issueATTR03, this.syntax.span(site), null));
        return false;
    }

    private add(this: mut<Evidence>, part: Part, site: NodeId, fact: Fact | null): boolean {
        if (fact === null || !this.item.state(new Statement(part.subject, part.position, fact))) return this.refuse(site);
        return true;
    }

    private list(this: mut<Evidence>, part: Part, key: string, site: NodeId): boolean {
        const data = this.syntax.production(site);
        if (!is<ArrayLiteral>(data)) return this.refuse(site);
        const entries = data.elements;
        if (key === "writes") {
            if (entries.count !== 2) return this.refuse(site);
            const yes = stringAt(this.syntax, this.syntax.child(site, entries.first));
            const no = stringAt(this.syntax, this.syntax.child(site, entries.first + 1));
            return this.add(part, site, yes === null || no === null ? null : writesNamed(yes, no));
        }
        if (entries.count === 0) return key === "calls" ? this.add(part, site, calledNever) : this.refuse(site);
        if (!this.reports.admitWork(chargeHeaders, entries.count, this.syntax.span(site))) return false;
        for (let i: uint32 = 0; i < entries.count; i += 1) {
            const entry = this.syntax.child(site, entries.first + i);
            if (key === "types" || key === "result") {
                if (!part.subject.same(subjectWhole)) return this.refuse(site);
                if (!this.fields(new Part(key === "types" ? subjectType : subjectResult, i), entry)) return false;
            } else {
                const fact = element(this.syntax, key, entry);
                if (!this.add(part, entry, fact)) return false;
            }
        }
        return true;
    }

    private field(this: mut<Evidence>, part: Part, key: string, site: NodeId): boolean {
        const whole = part.subject.same(subjectWhole);
        if (whole && key === "binds") {
            const form = this.syntax.production(site);
            if (is<Member>(form)) {
                if (!is<Identifier>(this.syntax.production(form.receiver.of(site))) || !is<Identifier>(this.syntax.production(form.name.of(site)))) {
                    return this.refuse(site);
                }
            } else if (!is<Identifier>(form)) return this.refuse(site);
            this.binding = site;
            return true;
        }
        if (whole && key === "receiver") return this.fields(new Part(subjectReceiver, 0), site);
        if (whole && key === "foreign") {
            const object = this.syntax.production(site);
            if (!is<RecordLiteral>(object) || object.fields.count !== 2) return this.refuse(site);
            for (let i: uint32 = 0; i < 2; i += 1) {
                const at = this.syntax.child(site, object.fields.first + i);
                const data = this.syntax.production(at);
                if (!is<FieldValue>(data) || !is<Identifier>(this.syntax.production(data.name.of(at)))) return this.refuse(at);
                const name = spelling(this.syntax, data.name.of(at));
                const value = stringAt(this.syntax, data.value.of(at));
                if (value === null || (name !== "archive" && name !== "symbol")) return this.refuse(at);
                if (!this.add(part, at, factNamed(name === "archive" ? "foreignArchive" : "foreignSymbol", value))) return false;
            }
            return true;
        }
        if (key === "writes" || key === "values" || key === "calls" || key === "types" || key === "result") return this.list(part, key, site);
        if (!whole && (key === "binds" || key === "receiver")) return this.refuse(site);
        if (key === "requires") {
            const residual = one(this.syntax, site, "text");
            const text = stringAt(this.syntax, residual ?? site);
            if (text === null) return this.refuse(site);
            const fact = residual === null ? requiresNamed(text, null) : requiresNamed("text", text);
            if (residual !== null && fact === null) {
                this.reports.report(Finding.plain(issueEXTERNAL02, this.syntax.span(residual), null));
                return false;
            }
            return this.add(part, site, fact);
        }
        const fact = scalar(this.syntax, key, site);
        return this.add(part, site, fact);
    }

    private fields(this: mut<Evidence>, part: Part, node: NodeId): boolean {
        const object = this.syntax.production(node);
        if (!is<RecordLiteral>(object) || object.fields.count === 0) return this.refuse(node);
        const fields = object.fields;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const site = this.syntax.child(node, fields.first + i);
            const field = this.syntax.production(site);
            if (!is<FieldValue>(field)) return this.refuse(site);
            const name = field.name.of(site);
            if (!is<Identifier>(this.syntax.production(name))) return this.refuse(name);
            const key = spelling(this.syntax, name);
            if (!this.reports.admitWork(chargeHeaders, i + 1, this.syntax.span(site))) return false;
            for (let j: uint32 = 0; j < i; j += 1) {
                const prior = this.syntax.child(node, fields.first + j);
                if (spelling(this.syntax, this.syntax.child(prior, 0)) === key) return this.refuse(name);
            }
            if (!this.field(part, key, field.value.of(site))) return false;
        }
        return true;
    }

    read(this: mut<Evidence>, node: NodeId, parameter: uint32 | null): boolean {
        const data = this.syntax.production(node);
        if (!is<Call>(data) || data.typeArguments !== null || data.inputs.count !== 1) return this.refuse(node);
        if (parameter === null) {
            if (this.whole !== null) return this.refuse(node);
            this.whole = node;
        }
        const subject = parameter === null ? new Part(subjectWhole, 0) : new Part(subjectInput, parameter);
        const record = this.syntax.child(node, data.inputs.first);
        return this.fields(subject, record);
    }
}
