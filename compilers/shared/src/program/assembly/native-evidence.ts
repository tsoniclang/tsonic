// Read authored evidence into the same typed statements as the platform reader.
import { issueATTR03, issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { nameAt } from "../../names/declarations/outline.js";
import {
    move,
    type owned,
    is,
    type borrow,
    type ImplicitlyCopyable,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { SourceText } from "../../platform/text.js";
import {
    AllowedNumber,
    AllowedText,
    AllowedTruth,
    ByteCount,
    calledNever,
    callTimeNamed,
    type Fact,
    factNamed,
    requiresNamed,
    Statement,
    type Subject,
    subjectInput,
    subjectReceiver,
    subjectResult,
    subjectType,
    subjectWhole,
    threadNamed,
    writesNamed,
} from "../../source/facts.js";
import type { Item } from "../../source/items.js";
import { ArrayLiteral, Call, FieldValue, Member, RecordLiteral } from "../../syntax/nodes/expression.js";
import { Identifier, TextLiteral } from "../../syntax/nodes/production.js";
import { falseLiteral, integerLiteral, Literal, nullLiteral, trueLiteral } from "../../syntax/tokens/leaves.js";
import type { ParsedFile } from "../../syntax/events/file.js";

class Part implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly position: uint32;
    constructor(subject: Subject, position: uint32) {
        this.subject = subject;
        this.position = position;
    }
}

function stringAt(file: ParsedFile, site: uint32): string | null {
    const value = file.rows.production(site);
    return is<TextLiteral>(value) ? value.text : null;
}

function flag(file: ParsedFile, site: uint32): boolean | null {
    const value = file.rows.production(site);
    if (!is<Literal>(value)) {
        return null;
    }
    if (value.same(trueLiteral)) {
        return true;
    }
    return value.same(falseLiteral) ? false : null;
}

function digits(file: ParsedFile, site: uint32): string {
    const span = file.rows.span(site);
    return file.unit().text().slice(span.start(), span.end()) ?? "";
}

function one(file: ParsedFile, node: uint32, key: string): uint32 | null {
    const object = file.rows.production(node);
    if (!is<RecordLiteral>(object) || object.fields.count !== 1) {
        return null;
    }
    const site = file.rows.child(node, object.fields.first);
    const field = file.rows.production(site);
    if (!is<FieldValue>(field)) {
        return null;
    }
    const name = site + field.name.offset;
    if (!is<Identifier>(file.rows.production(name)) || nameAt(file, name) !== key) {
        return null;
    }
    return site + field.value.offset;
}

function scalar(file: ParsedFile, key: string, site: uint32): Fact | null {
    const text = stringAt(file, site);
    if (
        key === "sendable" ||
        key === "shareable" ||
        key === "markerSite" ||
        key === "markerNamed" ||
        key === "markerRepeatable"
    ) {
        return null;
    }
    if (key === "thread") {
        const input = one(file, site, "input");
        if (input === null) {
            return text === null || text === "input" ? null : threadNamed(text, 0);
        }
        const slot = ByteCount.read(new SourceText(digits(file, input), 0));
        return slot === null ? null : threadNamed("input", slot.position);
    }
    if (key === "byteCount") {
        const token = file.rows.production(site);
        return is<Literal>(token) && token.same(integerLiteral) ? factNamed(key, digits(file, site)) : null;
    }
    if (key === "foreignSymbol" || key === "foreignArchive" || key === "nativeError") {
        return null;
    }
    if (
        key === "device" ||
        key === "encoded" ||
        key === "devicePlace" ||
        key === "fixed" ||
        key === "identity" ||
        key === "equality" ||
        key === "keeps" ||
        key === "reenters" ||
        key === "ends" ||
        key === "fails" ||
        key === "failslater" ||
        key === "failsclose"
    ) {
        const logical = flag(file, site);
        return logical === null ? null : factNamed(key, logical ? "yes" : "no");
    }
    return text === null ? null : factNamed(key, text);
}

function element(file: ParsedFile, key: string, site: uint32): Fact | null {
    const text = stringAt(file, site);
    if (key === "calls") {
        return text === null || text === "never" ? null : callTimeNamed(text);
    }
    if (text !== null) {
        return new AllowedText(text);
    }
    const logical = flag(file, site);
    if (logical !== null) {
        return new AllowedTruth(logical);
    }
    return AllowedNumber.read(digits(file, site));
}

export class Evidence {
    private readonly file: borrow<ParsedFile, file>;
    private reports: mut<Reports, reports>;
    private item: mut<Item, item>;
    binding: uint32 | null;
    comptimeBody: uint32 | null;
    deviceBody: uint32 | null;
    private whole: uint32 | null;

    constructor(file: ParsedFile, reports: mut<Reports>, item: mut<Item>) {
        this.file = file;
        this.item = item;
        this.reports = reports;
        this.binding = null;
        this.comptimeBody = null;
        this.deviceBody = null;
        this.whole = null;
    }

    private refuse(this: mut<Evidence>, site: uint32): boolean {
        this.reports.report(Finding.plain(issueATTR03, this.file.rows.span(site), null));
        return false;
    }

    private add(this: mut<Evidence>, part: Part, site: uint32, fact: owned<Fact | null>): boolean {
        if (fact === null || !this.item.state(new Statement(part.subject, part.position, move(fact)))) {
            return this.refuse(site);
        }
        return true;
    }

    private list(this: mut<Evidence>, part: Part, key: string, site: uint32): boolean {
        const data = this.file.rows.production(site);
        if (!is<ArrayLiteral>(data)) {
            return this.refuse(site);
        }
        const entries = data.elements;
        if (key === "writes") {
            if (entries.count !== 2) {
                return this.refuse(site);
            }
            const yes = stringAt(this.file, this.file.rows.child(site, entries.first));
            const no = stringAt(this.file, this.file.rows.child(site, entries.first + 1));
            return this.add(part, site, yes === null || no === null ? null : writesNamed(yes, no));
        }
        if (entries.count === 0) {
            return key === "calls" ? this.add(part, site, calledNever) : this.refuse(site);
        }
        if (!this.reports.admitWork(chargeHeaders, entries.count, this.file.rows.span(site))) {
            return false;
        }
        for (let i: uint32 = 0; i < entries.count; i += 1) {
            const entry = this.file.rows.child(site, entries.first + i);
            if (key === "types" || key === "result") {
                if (!part.subject.same(subjectWhole)) {
                    return this.refuse(site);
                }
                const token = this.file.rows.production(entry);
                if (key === "result" && is<Literal>(token) && token.same(nullLiteral)) {
                    continue;
                }
                if (!this.fields(new Part(key === "types" ? subjectType : subjectResult, i), entry)) {
                    return false;
                }
            } else {
                const fact = element(this.file, key, entry);
                if (!this.add(part, entry, fact)) {
                    return false;
                }
            }
        }
        return true;
    }

    private field(this: mut<Evidence>, part: Part, key: string, site: uint32): boolean {
        const whole = part.subject.same(subjectWhole);
        if (key === "comptimeBody" || key === "deviceBody") {
            if (!whole || !is<Identifier>(this.file.rows.production(site))) {
                return this.refuse(site);
            }
            if (key === "deviceBody") {
                this.deviceBody = site;
            } else {
                this.comptimeBody = site;
            }
            return true;
        }
        if (whole && key === "binds") {
            const form = this.file.rows.production(site);
            if (is<Member>(form)) {
                if (
                    !is<Identifier>(this.file.rows.production(site + form.receiver.offset)) ||
                    !is<Identifier>(this.file.rows.production(site + form.name.offset))
                ) {
                    return this.refuse(site);
                }
            } else if (!is<Identifier>(form)) {
                return this.refuse(site);
            }
            this.binding = site;
            return true;
        }
        if (whole && key === "receiver") {
            return this.fields(new Part(subjectReceiver, 0), site);
        }
        if (whole && key === "foreign") {
            const object = this.file.rows.production(site);
            if (!is<RecordLiteral>(object) || object.fields.count !== 2) {
                return this.refuse(site);
            }
            for (let i: uint32 = 0; i < 2; i += 1) {
                const at = this.file.rows.child(site, object.fields.first + i);
                const data = this.file.rows.production(at);
                if (!is<FieldValue>(data) || !is<Identifier>(this.file.rows.production(at + data.name.offset))) {
                    return this.refuse(at);
                }
                const name = nameAt(this.file, at + data.name.offset);
                const value = stringAt(this.file, at + data.value.offset);
                if (value === null || (name !== "archive" && name !== "symbol")) {
                    return this.refuse(at);
                }
                if (!this.add(part, at, factNamed(name === "archive" ? "foreignArchive" : "foreignSymbol", value))) {
                    return false;
                }
            }
            return true;
        }
        if (key === "writes" || key === "values" || key === "calls" || key === "types" || key === "result") {
            return this.list(part, key, site);
        }
        if (!whole && (key === "binds" || key === "receiver")) {
            return this.refuse(site);
        }
        if (key === "requires") {
            const residual = one(this.file, site, "text");
            const text = stringAt(this.file, residual ?? site);
            if (text === null) {
                return this.refuse(site);
            }
            const fact = residual === null ? requiresNamed(text, null) : requiresNamed("text", text);
            if (residual !== null && fact === null) {
                this.reports.report(Finding.plain(issueEXTERNAL02, this.file.rows.span(residual), null));
                return false;
            }
            return this.add(part, site, move(fact));
        }
        const fact = scalar(this.file, key, site);
        return this.add(part, site, fact);
    }

    private fields(this: mut<Evidence>, part: Part, node: uint32): boolean {
        const object = this.file.rows.production(node);
        if (!is<RecordLiteral>(object) || object.fields.count === 0) {
            return this.refuse(node);
        }
        const fields = object.fields;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const site = this.file.rows.child(node, fields.first + i);
            const field = this.file.rows.production(site);
            if (!is<FieldValue>(field)) {
                return this.refuse(site);
            }
            const name = site + field.name.offset;
            if (!is<Identifier>(this.file.rows.production(name))) {
                return this.refuse(name);
            }
            const key = nameAt(this.file, name);
            if (!this.reports.admitWork(chargeHeaders, i + 1, this.file.rows.span(site))) {
                return false;
            }
            for (let j: uint32 = 0; j < i; j += 1) {
                const prior = this.file.rows.child(node, fields.first + j);
                if (nameAt(this.file, this.file.rows.child(prior, 0)) === key) {
                    return this.refuse(name);
                }
            }
            if (!this.field(part, key, site + field.value.offset)) {
                return false;
            }
        }
        return true;
    }

    read(this: mut<Evidence>, node: uint32, parameter: uint32 | null): boolean {
        const data = this.file.rows.production(node);
        if (!is<Call>(data) || data.typeArguments !== null || data.inputs.count !== 1) {
            return this.refuse(node);
        }
        if (parameter === null) {
            if (this.whole !== null) {
                return this.refuse(node);
            }
            this.whole = node;
        }
        const subject = parameter === null ? new Part(subjectWhole, 0) : new Part(subjectInput, parameter);
        const record = this.file.rows.child(node, data.inputs.first);
        return this.fields(subject, record);
    }
}
