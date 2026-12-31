import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { Table } from "../../base/identity/table.js";
import { definitionName } from "../../names/declarations/declaration.js";
import { is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { startsAt } from "../../platform/strings.js";
import { type SourceText, unitWidth } from "../../platform/text.js";
import { isLineBreak } from "../../source/cursor.js";
import type { Span } from "../../source/span.js";
import {
    Constructor,
    Contract,
    Field,
    ModuleConstant,
    Parameter,
    Routine,
    TypeAlias,
} from "../../syntax/nodes/declaration.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Production } from "../../syntax/nodes/production.js";
import {
    Assignment,
    Branch,
    DoLoop,
    Evaluation,
    ForEach,
    ForLoop,
    Local,
    Protected,
    Return,
    Switch,
    Uninitialized,
    WhileLoop,
} from "../../syntax/nodes/statement.js";
import { LoopExit } from "../../syntax/tokens/leaves.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Site } from "../rows/boundary.js";
import { type Comments, SourceComment } from "../rows/comments.js";

function named(data: Production): boolean {
    return (
        is<Routine>(data) ||
        is<Contract>(data) ||
        is<Constructor>(data) ||
        is<Field>(data) ||
        is<TypeAlias>(data) ||
        is<ModuleConstant>(data)
    );
}

function writable(data: Production): boolean {
    return (
        named(data) ||
        is<Parameter>(data) ||
        is<Local>(data) ||
        is<Uninitialized>(data) ||
        is<Assignment>(data) ||
        is<Evaluation>(data) ||
        is<Return>(data) ||
        is<LoopExit>(data) ||
        is<Branch>(data) ||
        is<DoLoop>(data) ||
        is<ForLoop>(data) ||
        is<ForEach>(data) ||
        is<WhileLoop>(data) ||
        is<Protected>(data) ||
        is<Switch>(data)
    );
}

function nameOf(syntax: Syntax, node: NodeId, locations: Table<Node, Site>): Site | null {
    const data = syntax.production(node);
    if (named(data)) {
        return locations.at(definitionName(syntax, node));
    }
    if (is<Parameter>(data)) {
        return locations.at(data.name.of(node));
    }
    if (is<Local>(data)) {
        return locations.at(data.name.of(node));
    }
    if (is<Uninitialized>(data)) {
        return locations.at(data.name.of(node));
    }
    return null;
}

function pragma(line: string): boolean {
    return (
        startsAt(line, 0, "# sourceMappingURL=") ||
        startsAt(line, 0, "# sourceURL=") ||
        startsAt(line, 0, "@ sourceMappingURL=") ||
        startsAt(line, 0, "@ sourceURL=") ||
        startsAt(line, 0, "<reference ") ||
        startsAt(line, 0, "<amd-") ||
        startsAt(line, 0, "@ts-") ||
        startsAt(line, 0, "eslint-") ||
        startsAt(line, 0, "eslint ") ||
        startsAt(line, 0, "prettier-ignore") ||
        startsAt(line, 0, "#__PURE__") ||
        startsAt(line, 0, "@__PURE__")
    );
}

function space(source: SourceText, offset: uint32): boolean {
    return source.hasScalar(offset, 32) || source.hasScalar(offset, 9);
}

function lines(source: SourceText, span: Span, doc: boolean): List<string> {
    let result = createList<string>();
    const block = source.hasScalar(span.start() + 1, 42);
    const end = block ? span.end() - 2 : span.end();
    const prefix: uint32 = doc ? 3 : 2;
    let start = span.start() + prefix;
    let first = true;
    let blank: uint32 = 0;
    while (start < end) {
        let margin = start;
        while (margin < end && space(source, margin)) {
            margin += 1;
        }
        if (!first && margin < end && source.hasScalar(margin, 42)) {
            start = margin + 1;
        }
        if ((first || start > margin) && start < end && space(source, start)) {
            start += 1;
        }
        let cursor = start;
        let limit = start;
        while (cursor < end) {
            const scalar = source.scalarAt(cursor);
            if (scalar === null || isLineBreak(scalar)) {
                break;
            }
            cursor += unitWidth(scalar);
            if (scalar !== 32 && scalar !== 9) {
                limit = cursor;
            }
        }
        if (limit > start) {
            while (blank > 0) {
                appendRow(result, "");
                blank -= 1;
            }
            appendRow(result, source.slice(start, limit) ?? "");
        } else if (rowCount(result) !== 0) {
            blank += 1;
        }
        if (cursor === end) {
            break;
        }
        start = cursor + 1;
        if (source.hasScalar(cursor, 13) && source.hasScalar(start, 10)) {
            start += 1;
        }
        first = false;
    }
    return move(result);
}

function adjacent(source: SourceText, start: uint32, end: uint32): boolean {
    for (let offset = start; offset < end; offset += 1) {
        if (!space(source, offset) && !source.hasScalar(offset, 44) && !source.hasScalar(offset, 59)) {
            return false;
        }
    }
    return true;
}

// Stop at the first token or comment delimiter. Count a CRLF once.
function blankBefore(source: SourceText, start: uint32): boolean {
    let offset = start;
    let line = false;
    while (offset !== 0) {
        offset -= 1;
        if (space(source, offset)) {
            continue;
        }
        const scalar = source.scalarAt(offset);
        if (scalar === null || !isLineBreak(scalar)) {
            return false;
        }
        if (line) {
            return true;
        }
        if (scalar === 10 && offset !== 0 && source.hasScalar(offset - 1, 13)) {
            offset -= 1;
        }
        line = true;
    }
    return false;
}

function statement(data: Production): boolean {
    return !named(data) && !is<Parameter>(data);
}

// A leading comment, when present, has already fixed this group's gap.
function gap(
    syntax: Syntax,
    locations: Table<Node, Site>,
    comments: mut<Comments>,
    source: SourceText,
    id: NodeId,
): void {
    const span = syntax.span(id);
    if (statement(syntax.production(id)) && blankBefore(source, span.start())) {
        comments.add(span.key(), locations.at(id), nameOf(syntax, id, locations), true, null);
    }
}

// Both streams are ordered. End a child before considering its parent as the previous sibling.
export function publishComments(syntax: Syntax, locations: Table<Node, Site>, comments: mut<Comments>): void {
    for (let fileIndex: uint32 = 0; fileIndex < syntax.modules; fileIndex += 1) {
        const file = syntax.file(fileIndex);
        const spans: borrow<List<Span> | null> = file.parsed.rows.comments;
        const source = file.parsed.unit().text();
        const end = file.end();
        let open = new IdList<Node>();
        let previous: NodeId | null = null;
        let next: NodeId | null = null;
        let cursor = file.start;
        for (let i: uint32 = 0; spans !== null && i < rowCount(spans); i += 1) {
            const span = rowAt(spans, i);
            const mark: uint32 = source.hasScalar(span.start() + 1, 47) ? 47 : 42;
            const doc = source.hasScalar(span.start() + 2, mark) && !source.hasScalar(span.start() + 3, mark);
            let text = lines(source, span, doc);
            if (rowCount(text) === 0 || pragma(rowAt(text, 0))) {
                continue;
            }
            while (true) {
                while (next === null && cursor < end) {
                    const node = new Id<Node>(cursor);
                    cursor += 1;
                    if (writable(syntax.production(node))) {
                        next = node;
                    }
                }
                const candidate = next;
                if (candidate === null) {
                    break;
                }
                const start = syntax.span(candidate).start();
                if (start >= span.start()) {
                    break;
                }
                while (open.count() !== 0 && syntax.span(open.at(open.count() - 1)).end() <= start) {
                    open.pop();
                }
                gap(syntax, locations, comments, source, candidate);
                open.append(candidate);
                previous = null;
                next = null;
            }
            while (open.count() !== 0 && syntax.span(open.at(open.count() - 1)).end() <= span.start()) {
                previous = open.pop();
            }
            const parent: NodeId | null = open.count() === 0 ? null : open.at(open.count() - 1);
            const follows = !doc && previous !== null && adjacent(source, syntax.span(previous).end(), span.start());
            const inside = next !== null && (parent === null || syntax.span(next).start() < syntax.span(parent).end());
            const trailing = follows || !inside;
            const owner: NodeId | null = trailing ? (previous ?? parent) : next;
            if (owner !== null) {
                const comment = new SourceComment(doc, trailing, move(text));
                const blank = !trailing && statement(syntax.production(owner)) && blankBefore(source, span.start());
                comments.add(span.key(), locations.at(owner), nameOf(syntax, owner, locations), blank, move(comment));
            }
        }
        if (next !== null) {
            gap(syntax, locations, comments, source, next);
        }
        while (cursor < end) {
            const node = new Id<Node>(cursor);
            cursor += 1;
            if (writable(syntax.production(node))) {
                gap(syntax, locations, comments, source, node);
            }
        }
    }
}
