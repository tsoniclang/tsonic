import {
    constructorNameRole,
    bindingNameRole,
    valueNameRole,
    literalThis,
    integerLiteral,
    floatLiteral,
    trueLiteral,
    falseLiteral,
    nullLiteral,
} from "../tokens/leaves.js";
import { arrowParameterRole, sequenceTypeArguments, sequenceConstructorTarget } from "../tokens/declaration-roles.js";
import { TextLiteral } from "../nodes/production.js";
import { parameter } from "../events/declaration-data.js";
import { sequence } from "../events/type-data.js";
import { chargeExpression, chargeParameter, chargeType } from "../../diagnostics/dimensions.js";
import {
    type Terminal,
    tokenArrow,
    tokenColon,
    tokenComma,
    tokenFloat,
    tokenGreater,
    tokenInteger,
    tokenLParen,
    tokenLess,
    tokenRParen,
    tokenSlash,
    tokenSlashAssign,
    tokenString,
    tokenTemplate,
} from "../tokens/terminals.js";
import type { Reports } from "../../diagnostics/reports.js";
import { move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { Children, type Completions } from "../events/events.js";
import { binding, failure, unsupported, keyword, readPointedName, reserved, word } from "../grammar/grammar.js";
import type { Scanner } from "../tokens/scan.js";
import { readParts } from "./destructuring.js";
import { arrayTarget, beginsParts } from "../grammar/lookahead.js";
import type { FunctionModifier } from "../tokens/modifier.js";
import { type ReadExpression, readArray, readResult, readType, readTypeArgument } from "../grammar/types.js";
import { ArrowHead, allowsArrow, prefix, type Operation } from "../grammar/precedence.js";

function literal(kind: Terminal): boolean {
    return kind.same(tokenString) || kind.same(tokenInteger) || kind.same(tokenFloat);
}

export function startsExpression(scanner: Scanner): boolean {
    const kind = scanner.kind();
    if (
        prefix(scanner) !== null ||
        literal(kind) ||
        kind.same(tokenTemplate) ||
        beginsParts(kind) ||
        kind.same(tokenSlash) ||
        kind.same(tokenSlashAssign)
    ) {
        return true;
    }
    return (
        word(kind) &&
        (!reserved(scanner) ||
            keyword(scanner, "this") ||
            keyword(scanner, "new") ||
            keyword(scanner, "true") ||
            keyword(scanner, "false") ||
            keyword(scanner, "null"))
    );
}

export function operand(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    open: Operation | null,
    reports: mut<Reports>,
): boolean {
    const span = scanner.span();
    const kind = scanner.kind();
    if (!literal(kind) && !word(kind)) {
        return failure(scanner, reports, "Expression", "Expression");
    }
    if (!reports.admitNodes(chargeExpression, 1, span)) {
        return false;
    }
    if (kind.same(tokenInteger)) {
        events.leaf(integerLiteral, span);
    } else if (kind.same(tokenFloat)) {
        events.leaf(floatLiteral, span);
    } else if (kind.same(tokenString)) {
        events.leaf(new TextLiteral(scanner.stringValue()), span);
    } else if (scanner.decodedName() === null && scanner.wordIs("true")) {
        events.leaf(trueLiteral, span);
    } else if (scanner.decodedName() === null && scanner.wordIs("false")) {
        events.leaf(falseLiteral, span);
    } else if (scanner.decodedName() === null && scanner.wordIs("null")) {
        events.leaf(nullLiteral, span);
    } else if (keyword(scanner, "this")) {
        events.leaf(literalThis, span);
    } else if (reserved(scanner)) {
        return unsupported(scanner, reports, "Expression");
    } else {
        const decoded = scanner.decodedName();
        if (!scanner.scan(reports)) {
            return false;
        }
        if (allowsArrow(open) && scanner.kind().same(tokenArrow) && !scanner.lineBefore()) {
            events.text(bindingNameRole, span, decoded);
            return true;
        }
        events.text(valueNameRole, span, decoded);
        return true;
    }
    return scanner.scan(reports);
}

function typeArguments(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    depth: uint32,
    reports: mut<Reports>,
): uint32 | null {
    if (!reports.enter(chargeType, depth, scanner.span()) || !scanner.scan(reports)) {
        return null;
    }
    while (true) {
        if (!readTypeArgument(scanner, events, reports, depth + 1)) {
            return null;
        }
        if (!scanner.kind().same(tokenComma)) {
            break;
        }
        if (!scanner.scan(reports)) {
            return null;
        }
        if (scanner.kind().same(tokenGreater)) {
            break;
        }
        if (!reports.admitNodes(chargeType, 1, scanner.span())) {
            return null;
        }
    }
    if (!scanner.kind().same(tokenGreater)) {
        failure(scanner, reports, "Greater", "Expression");
        return null;
    }
    const end = scanner.end();
    return scanner.scan(reports) ? end : null;
}

export function callAngles(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    depth: uint32,
    reports: mut<Reports>,
): boolean {
    if (!scanner.beginCallAngles()) {
        return false;
    }
    const saved = scanner.bookmark();
    const start = scanner.start();
    const first = events.count();
    reports.beginSyntaxTrial();
    const closer = reports.admitNodes(chargeType, 1, scanner.span())
        ? typeArguments(scanner, events, depth, reports)
        : null;
    const commit = closer !== null && scanner.kind().same(tokenLParen);
    if (commit) {
        reports.commitSyntaxTrial();
    } else {
        reports.discardSyntaxTrial();
        scanner.restore(saved);
    }
    if (closer !== null && commit) {
        const data = sequence(new Children(events, first), sequenceTypeArguments);
        events.close(move(data), scanner.range(start, closer), first);
    } else {
        events.discard(first);
    }
    return commit;
}

export function construction(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    depth: uint32,
    read: ReadExpression,
    reports: mut<Reports>,
): boolean {
    const first = events.count();
    if (!reports.enter(chargeExpression, depth, scanner.span()) || !scanner.scan(reports)) {
        return false;
    }
    if (arrayTarget(scanner)) {
        if (!readArray(scanner, events, reports, depth + 1, read)) {
            return false;
        }
        if (!scanner.kind().same(tokenLParen)) {
            return failure(scanner, reports, "LParen", "Expression");
        }
        return scanner.scan(reports);
    }
    if (!word(scanner.kind()) || reserved(scanner)) {
        return failure(scanner, reports, "BindingName", "Expression");
    }
    if (!reports.admitNodes(chargeExpression, 2, scanner.span())) {
        return false;
    }
    const target = readPointedName(scanner, reports, "Expression");
    if (target === null) {
        return false;
    }
    const name = target.span;
    events.text(constructorNameRole, name, target.text);
    let end = name.end();
    if (scanner.kind().same(tokenLess)) {
        const closer = typeArguments(scanner, events, depth + 1, reports);
        if (closer === null) {
            return false;
        }
        end = closer;
    }
    const data = sequence(new Children(events, first), sequenceConstructorTarget);
    events.close(move(data), scanner.range(name.start(), end), first);
    if (!scanner.kind().same(tokenLParen)) {
        return failure(scanner, reports, "LParen", "Expression");
    }
    return scanner.scan(reports);
}

// Where the inputs of an arrow stand, and what stands before them.
export class InputsAt implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly suspension: FunctionModifier | null;

    constructor(depth: uint32, suspension: FunctionModifier | null) {
        this.depth = depth;
        this.suspension = suspension;
    }
}

export function arrowInputs(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    at: InputsAt,
    read: ReadExpression,
): ArrowHead | null {
    const start = events.count();
    const depth = at.depth;
    // Both ordinary and async heads previewed the first token after the opening parenthesis.
    if (!scanner.scan(reports)) {
        return null;
    }
    while (!scanner.kind().same(tokenRParen)) {
        const first = events.count();
        const name = scanner.span();
        if (!reports.admitNodes(chargeParameter, 2, name)) {
            return null;
        }
        if (beginsParts(scanner.kind())) {
            if (!readParts(scanner, events, reports, depth, read)) {
                return null;
            }
        } else if (!binding(scanner, events, reports)) {
            return null;
        }
        if (scanner.kind().same(tokenColon)) {
            if (
                !reports.admitNodes(chargeType, 1, scanner.span()) ||
                !scanner.scan(reports) ||
                !readType(scanner, events, reports, "Parameters", depth)
            ) {
                return null;
            }
        }
        const end = events.lastEnd();
        const data = parameter(new Children(events, first), arrowParameterRole);
        events.close(move(data), scanner.range(name.start(), end), first);
        if (!scanner.kind().same(tokenComma)) {
            break;
        }
        if (!scanner.scan(reports)) {
            return null;
        }
    }
    if (!scanner.kind().same(tokenRParen)) {
        failure(scanner, reports, "RParen", "Parameters");
        return null;
    }
    if (!scanner.scan(reports)) {
        return null;
    }
    const inputs = new Children(events, start).from(0);
    const annotation = scanner.kind().same(tokenColon) ? events.nextChild(start) : null;
    if (annotation !== null) {
        if (
            !reports.admitNodes(chargeType, 1, scanner.span()) ||
            !scanner.scan(reports) ||
            !readResult(scanner, events, reports, depth)
        ) {
            return null;
        }
    }
    if (!scanner.kind().same(tokenArrow)) {
        failure(scanner, reports, "Arrow", "Expression");
        return null;
    }
    if (scanner.lineBefore()) {
        unsupported(scanner, reports, "Expression");
        return null;
    }
    return scanner.scan(reports) ? new ArrowHead(inputs, annotation, at.suspension) : null;
}
