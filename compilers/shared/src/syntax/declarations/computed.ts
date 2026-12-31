import { issueCODE02, issueCODE05 } from "../../diagnostics/codes.js";
import { chargeModule, chargeType } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import { SourceCursor } from "../../source/cursor.js";
import type { UnitSource } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { SyntaxBuilder } from "../events/builder.js";
import { Siblings } from "../nodes/children.js";
import { ComputedFunction, Parameter } from "../nodes/declaration.js";
import { ordinaryParameter, sequenceTypeParameters } from "../tokens/declaration-roles.js";
import { Children, Completions } from "../events/events.js";
import { Arrow, Unary } from "../nodes/expression.js";
import { ParsedFile } from "../events/file.js";
import { reserved, word } from "../grammar/grammar.js";
import { bindingNameRole } from "../tokens/leaves.js";
import { evaluateRelay, evaluateYield, unaryAwait } from "../tokens/operation-roles.js";
import { Scanner } from "../tokens/scan.js";
import { Evaluation, ForEach } from "../nodes/statement.js";
import { readValue } from "./statements.js";
import { tokenComma, tokenEnd, tokenError, tokenGreater, tokenLess, tokenLParen } from "../tokens/terminals.js";
import { sequence, typeParameter } from "../events/type-data.js";
import { builtin } from "../grammar/types.js";

const oneArrow = "The text of `code` is one arrow, with an expression or a block. Nothing stands behind it.";
const plainNames = "Only names stand between < and > in the text of `code`, one for each type.";
const inBrackets = "Behind the names in < and > the inputs of the arrow stand in parentheses: `<A>(x) => …`.";
const noOther = "There is no other arrow in the text of `code`. Write a function in the module and call it.";
const noWaiting = "The arrow of a text of `code` has no `async`, no `await` and no `yield`.";
const languageName = "This name belongs to the language.";

function refuse(site: Span, reason: string, reports: mut<Reports>): boolean {
    reports.report(Finding.hinted(issueCODE02, site, null, reason));
    return false;
}

function name(events: mut<Completions>, site: Span, spelling: string | null): void {
    const first = events.count();
    events.text(bindingNameRole, site, spelling);
    const data = typeParameter(new Children(events, first), false, false);
    events.close(move(data), site, first);
}

// A computed text has one item. A reported lexical error leaves no next item to recover.
function next(scanner: mut<Scanner>, reports: mut<Reports>): boolean {
    return scanner.scan(reports) && !scanner.kind().same(tokenError);
}

// Reads `<A, B>` if it is there. Null after a finding.
function writtenNames(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): uint32 | null {
    if (!scanner.kind().same(tokenLess)) {
        return 0;
    }
    if (!next(scanner, reports)) {
        return null;
    }
    let own: uint32 = 0;
    while (true) {
        const site = scanner.span();
        if (!word(scanner.kind()) || reserved(scanner)) {
            refuse(site, plainNames, reports);
            return null;
        }
        if (builtin(scanner) !== null) {
            reports.report(Finding.hinted(issueCODE05, site, null, languageName));
            return null;
        }
        if (!reports.admitNodes(chargeType, 2, site)) {
            return null;
        }
        name(events, site, scanner.decodedName());
        own += 1;
        if (!next(scanner, reports)) {
            return null;
        }
        if (!scanner.kind().same(tokenComma)) {
            break;
        }
        if (!next(scanner, reports)) {
            return null;
        }
    }
    if (scanner.kind().same(tokenGreater)) {
        return own;
    }
    refuse(scanner.span(), plainNames, reports);
    return null;
}

class Refusal {
    site: Span | null;
    reason: string;

    constructor() {
        this.site = null;
        this.reason = oneArrow;
    }

    // The first place counts.
    add(this: mut<Refusal>, site: Span, reason: string): void {
        if (this.site !== null && this.site.start() <= site.start()) {
            return;
        }
        this.site = site;
        this.reason = reason;
    }
}

// What an arrow of the language can have and the one of a text cannot.
function excess(events: Completions, first: uint32): Refusal {
    let found = new Refusal();
    const last = events.count() - 1;
    for (let index = first; index <= last; index += 1) {
        const event = events.at(index);
        const data = event.data;
        if (is<Arrow>(data)) {
            const modifier = data.suspension;
            if (index !== last) {
                found.add(event.span, noOther);
            } else if (modifier !== null) {
                found.add(modifier.word ?? modifier.star ?? event.span, noWaiting);
            }
        } else if (
            (is<Unary>(data) && data.operator.same(unaryAwait)) ||
            (is<ForEach>(data) && data.waits) ||
            (is<Evaluation>(data) && (data.role.same(evaluateYield) || data.role.same(evaluateRelay)))
        ) {
            found.add(event.span, noWaiting);
        }
    }
    return move(found);
}

// The names and the parts of the arrow become the children of one definition.
function define(events: mut<Completions>, own: uint32, site: Span): void {
    const base: uint32 = events.rootCount() - 1;
    const arrow = events.open().data;
    if (!is<Arrow>(arrow)) {
        throw new Error("Expected an arrow");
    }
    const inputs = new Siblings(base, arrow.parameters.count);
    for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
        const data = events.at(events.root(base + slot)).data;
        if (!is<Parameter>(data)) {
            throw new Error("Expected a parameter");
        }
        events.replace(base + slot, new Parameter(ordinaryParameter, data.name, data.annotation));
    }
    const children = new Children(events, 0);
    const annotation = arrow.annotation === null ? null : children.at(base + inputs.count);
    const names = base === 0 ? null : children.at(0);
    const body = children.last();
    events.close(new ComputedFunction(names, own, inputs, annotation, body), site, 0);
}

function read(scanner: mut<Scanner>, around: List<string>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!next(scanner, reports)) {
        return false;
    }
    const start = scanner.start();
    const own = writtenNames(scanner, events, reports);
    if (own === null) {
        return false;
    }
    const end = own === 0 ? start : scanner.end();
    if (own !== 0) {
        if (!next(scanner, reports)) {
            return false;
        }
        if (!scanner.kind().same(tokenLParen)) {
            return refuse(scanner.span(), inBrackets, reports);
        }
    }
    const nowhere = scanner.range(start, start);
    if (!reports.admitNodes(chargeType, 2 * rowCount(around), nowhere)) {
        return false;
    }
    for (let position: uint32 = 0; position < rowCount(around); position += 1) {
        name(events, nowhere, rowAt(around, position));
    }
    if (events.count() !== 0) {
        const list = sequence(new Children(events, 0), sequenceTypeParameters);
        events.close(move(list), scanner.range(start, end), 0);
    }
    const first = events.count();
    if (scanner.kind().same(tokenEnd)) {
        return refuse(scanner.span(), oneArrow, reports);
    }
    if (!readValue(scanner, events, reports, 0) || scanner.kind().same(tokenError)) {
        return false;
    }
    const last = events.at(events.count() - 1);
    if (!is<Arrow>(last.data)) {
        return refuse(last.span, oneArrow, reports);
    }
    if (!scanner.kind().same(tokenEnd)) {
        return refuse(scanner.span(), oneArrow, reports);
    }
    const found = excess(events, first);
    if (found.site !== null) {
        return refuse(found.site, found.reason, reports);
    }
    define(events, own, scanner.range(start, last.span.end()));
    return true;
}

// The text of a `code`: one arrow, with a name in `<…>` for each type of the list. `around` has the names of the type
// parameters that are visible at the place of `code`. Null after a finding.
export function parseComputed(unit: owned<UnitSource>, around: List<string>, reports: mut<Reports>): ParsedFile | null {
    if (!reports.admitNodes(chargeModule, 1, new Span(unit.key(), 0, 0))) {
        return null;
    }
    let cursor = new SourceCursor(unit.text());
    let events = new Completions();
    let scanner = new Scanner(unit.key(), unit.text(), cursor);
    if (!read(scanner, around, events, reports)) {
        return null;
    }
    let builder = new SyntaxBuilder();
    // ComputedFunction has no item charge. Interning its names in finish still needs table space.
    if (!builder.appendItem(move(events), reports)) {
        return null;
    }
    const rows = builder.finish(move(unit), true, reports);
    if (rows === null) {
        return null;
    }
    return new ParsedFile(move(rows), move(cursor));
}
