import { length16, unitWidth } from "@platform/text";
import { Authored } from "../files.js";
import { TextIndex } from "@base/text/text-index";
import { type borrow, type mut, type owned, is, move, type uint32, Error } from "@platform/core";
import { type List, appendRow, createList, editRow, popRow, rowAt, rowCount, swapRows } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, startsAt, unitLength } from "@platform/strings";
import { type TextPieces, appendText, createText, finishText } from "@platform/unicode";
import { concat } from "../../platform/format.js";

export interface ImportNames {
    scope(prefix: string): boolean;
    preferred(prefix: string, path: string): string | null;
    distinguish(path: string, parent: string, name: string): string;
}

// A layout boundary records the spelling on either side of a line break.
class OpenGroup {}
class BetweenItems {
    readonly aligned: boolean;
    constructor(aligned: boolean) {
        this.aligned = aligned;
    }
}
class CloseGroup {
    readonly brace: boolean;
    constructor(brace: boolean) {
        this.brace = brace;
    }
}
class ContinuationIndent {}
type Edge = OpenGroup | BetweenItems | CloseGroup | Authored | ContinuationIndent;

class Boundary {
    readonly edge: Edge;
    readonly depth: uint32;
    readonly broken: string | null;

    constructor(edge: owned<Edge>, depth: uint32, broken: owned<string | null>) {
        this.edge = move(edge);
        this.depth = depth;
        this.broken = broken;
    }
}

// A path refers to the item, including its module. An associated member
// stays after its owner. A reserved slot for a parameter is plain text.
class Part {
    last: uint32;
    limit: uint32;
    multiline: boolean;
    boundary: Boundary | null;
    readonly before: string;
    value: string;
    readonly path: boolean;

    constructor(before: owned<string>, value: owned<string>, path: boolean) {
        this.last = 0;
        this.limit = 0;
        this.multiline = false;
        this.boundary = null;
        this.before = before;
        this.value = value;
        this.path = path;
    }
}

class Choice {
    readonly path: string;
    readonly source: string;
    readonly requested: string | null;
    name: string | null;

    constructor(path: owned<string>, source: owned<string>, requested: owned<string | null>) {
        this.path = path;
        this.source = source;
        this.requested = requested;
        this.name = null;
    }
}

// Keep the original spelling for unsupported paths such as a provider
// expression. A generated item has one owning source module.
function item(path: string, scopes: ImportNames): string {
    if (startsAt(path, 0, "crate::")) {
        let at: uint32 = 7;
        let selected = path;
        for (;;) {
            const end = findUnits(path, "::", at);
            if (end === null) {
                return selected;
            }
            const scope = sliceUnits(path, 0, end + 2) ?? path;
            if (scopes.scope(scope)) {
                const member = findUnits(path, "::", end + 2);
                selected = member === null ? path : (sliceUnits(path, 0, member) ?? path);
            }
            at = end + 2;
        }
    } else {
        let start: uint32 = 0;
        while (true) {
            const end = findUnits(path, "::", start);
            if (end === null) {
                break;
            }
            const initial = scalarAt(path, start);
            if (initial !== null && initial >= 65 && initial <= 90) {
                return sliceUnits(path, 0, end) ?? path;
            }
            start = end + 2;
        }
    }
    return path;
}

function simple(path: string): string | null {
    let start: uint32 = 0;
    while (true) {
        const separator = findUnits(path, "::", start);
        if (separator === null) {
            break;
        }
        start = separator + 2;
    }
    if (start === 0 || start >= unitLength(path)) {
        return null;
    }
    return sliceUnits(path, start, unitLength(path));
}

// Compare decimal runs without converting an arbitrary identifier suffix
// to a machine integer. A leading zero breaks ties only at equal value.
function digits(text: string, start: uint32): uint32 {
    let end = start;
    while (end < unitLength(text)) {
        const scalar = scalarAt(text, end);
        if (scalar === null || scalar < 48 || scalar > 57) {
            break;
        }
        end += 1;
    }
    return end;
}

function before(left: string, right: string): boolean {
    let a: uint32 = 0;
    let b: uint32 = 0;
    const x = unitLength(left);
    const y = unitLength(right);
    while (a < x && b < y) {
        const l = scalarAt(left, a) ?? 0;
        const r = scalarAt(right, b) ?? 0;
        if (l >= 48 && l <= 57 && r >= 48 && r <= 57) {
            const endA = digits(left, a);
            const endB = digits(right, b);
            const widthA = endA - a;
            const widthB = endB - b;
            while (a + 1 < endA && (scalarAt(left, a) ?? 0) === 48) {
                a += 1;
            }
            while (b + 1 < endB && (scalarAt(right, b) ?? 0) === 48) {
                b += 1;
            }
            if (endA - a !== endB - b) {
                return endA - a < endB - b;
            }
            while (a < endA) {
                const digitA = scalarAt(left, a) ?? 0;
                const digitB = scalarAt(right, b) ?? 0;
                if (digitA !== digitB) {
                    return digitA < digitB;
                }
                a += 1;
                b += 1;
            }
            if (widthA !== widthB) {
                return widthA > widthB;
            }
        } else {
            if (l !== r) {
                return l < r;
            }
            a += unitWidth(l);
            b += unitWidth(r);
        }
    }
    return a === x && b < y;
}

class Group {
    readonly parent: string;
    names: List<string>;
    width: uint32;

    constructor(parent: owned<string>) {
        this.parent = parent;
        this.names = createList<string>();
        this.width = length16(parent) + 7;
    }

    add(this: mut<Group>, name: string): void {
        this.width += length16(name) + 2;
        appendRow(this.names, name);
        for (let i = rowCount(this.names) - 1; i > 0; i -= 1) {
            if (!before(name, rowAt(this.names, i - 1))) {
                break;
            }
            swapRows(this.names, i, i - 1);
        }
    }

    write(out: mut<TextPieces>): uint32 {
        const count = rowCount(this.names);
        appendText(out, "use ");
        appendText(out, this.parent);
        if (count === 1) {
            appendText(out, "::");
            appendText(out, rowAt(this.names, 0));
            appendText(out, ";\n");
            return 1;
        }
        const wrap = this.width > 100;
        appendText(out, "::{");
        let column: uint32 = 0;
        let lines: uint32 = 1;
        for (let i: uint32 = 0; i < count; i += 1) {
            const word = rowAt(this.names, i);
            const length = length16(word);
            if (wrap && (i === 0 || column + length + 2 > 100)) {
                appendText(out, "\n    ");
                lines += 1;
                column = 4;
            } else if (i !== 0) {
                appendText(out, " ");
                column += 1;
            }
            appendText(out, word);
            column += length;
            if (wrap || i + 1 < count) {
                appendText(out, ",");
                column += 1;
            }
        }
        appendText(out, wrap ? "\n};\n" : "};\n");
        return wrap ? lines + 1 : lines;
    }
}

class Imports {
    private readonly scopes: borrow<ImportNames, scopes>;
    private readonly prefix: string;
    private names: TextIndex;
    private choices: List<Choice>;
    private reserved: TextIndex;
    private locals: TextIndex;
    lines: uint32;

    constructor(prefix: owned<string>, scopes: ImportNames) {
        this.scopes = scopes;
        this.prefix = prefix;
        this.names = new TextIndex(0xffff_fff0);
        this.choices = createList<Choice>();
        this.reserved = new TextIndex(0xffff_fff0);
        this.locals = new TextIndex(0xffff_fff0);
        this.lines = 0;
    }

    bind(this: mut<Imports>, name: string): void {
        this.reserved.intern(name);
    }

    shadow(this: mut<Imports>, name: string): void {
        this.bind(name);
        this.locals.intern(name);
    }

    private local(path: string, name: string): boolean {
        return startsAt(path, 0, this.prefix) && unitLength(path) === unitLength(this.prefix) + unitLength(name);
    }

    refer(this: mut<Imports>, reference: string): void {
        const path = item(reference, this.scopes);
        const name = simple(path);
        if (name === null) {
            return;
        }
        if (this.local(path, name)) {
            this.bind(name);
            return;
        }
        const key = this.names.intern(path);
        if (key === null) {
            throw new Error("Rust import limit");
        }
        if (key === rowCount(this.choices)) {
            appendRow(this.choices, new Choice(path, name, this.scopes.preferred(this.prefix, path)));
        }
    }

    // The shortest usable alias is formed from the nearest enclosing module.
    private alias(choice: Choice, name: string): string | null {
        const initial = scalarAt(name, 0);
        const runtime =
            startsAt(choice.path, 0, "tsonic_runtime::") && initial !== null && initial >= 97 && initial <= 122;
        if (!runtime && !startsAt(choice.path, 0, "crate::")) {
            return null;
        }
        let prefix = sliceUnits(choice.path, 0, unitLength(choice.path) - unitLength(choice.source) - 2) ?? "";
        let suffix = name;
        for (;;) {
            const parent = simple(prefix);
            if (parent === null) {
                return null;
            }
            const word = this.scopes.distinguish(choice.path, parent, suffix);
            if (this.reserved.lookup(word) === null) {
                return word;
            }
            suffix = word;
            prefix = sliceUnits(prefix, 0, unitLength(prefix) - unitLength(parent) - 2) ?? "";
        }
    }

    private choose(this: mut<Imports>): void {
        let taken = new TextIndex(0xffff_fff0);
        let repeated = new TextIndex(0xffff_fff0);
        for (let i: uint32 = 0; i < rowCount(this.choices); i += 1) {
            const row = rowAt(this.choices, i);
            const word = row.requested ?? row.source;
            if (taken.lookup(word) !== null) {
                repeated.intern(word);
            }
            taken.intern(word);
        }
        for (let pass: uint32 = 0; pass < 3; pass += 1) {
            for (let i: uint32 = 0; i < rowCount(this.choices); i += 1) {
                const row = rowAt(this.choices, i);
                const word = row.requested ?? row.source;
                const priority: uint32 = row.requested !== null ? 0 : startsAt(row.path, 0, "crate::") ? 2 : 1;
                if (
                    pass !== priority ||
                    this.reserved.lookup(word) !== null ||
                    (pass === 2 && repeated.lookup(word) !== null)
                ) {
                    continue;
                }
                this.reserved.intern(word);
                editRow(this.choices, i).name = word;
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.choices); i += 1) {
            const row = rowAt(this.choices, i);
            if (row.name !== null) {
                continue;
            }
            if (
                row.requested !== null &&
                this.reserved.lookup(row.source) === null &&
                repeated.lookup(row.source) === null
            ) {
                const source: borrow<string> = row.source;
                this.reserved.intern(source);
                editRow(this.choices, i).name = source;
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.choices); i += 1) {
            const row = rowAt(this.choices, i);
            if (row.name !== null) {
                continue;
            }
            const alias = this.alias(row, row.source);
            if (alias !== null) {
                this.reserved.intern(alias);
                editRow(this.choices, i).name = alias;
            }
        }
    }

    write(this: mut<Imports>, out: mut<TextPieces>): void {
        this.choose();
        let parents = new TextIndex(0xffff_fff0);
        let groups = createList<Group>();
        for (let i: uint32 = 0; i < rowCount(this.choices); i += 1) {
            const choice = rowAt(this.choices, i);
            const name = choice.name;
            if (name === null) {
                continue;
            }
            const end = unitLength(choice.path) - unitLength(choice.source) - 2;
            const parent = sliceUnits(choice.path, 0, end) ?? "";
            const key = parents.intern(parent);
            if (key === null) {
                throw new Error("Rust import group limit");
            }
            if (key === rowCount(groups)) {
                appendRow(groups, new Group(parent));
            }
            editRow(groups, key).add(name === choice.source ? name : concat(choice.source, concat(" as ", name)));
        }
        for (let i: uint32 = 1; i < rowCount(groups); i += 1) {
            for (let j = i; j > 0; j -= 1) {
                const current = rowAt(groups, j);
                const previous = rowAt(groups, j - 1);
                if (!before(current.parent, previous.parent)) {
                    break;
                }
                swapRows(groups, j, j - 1);
            }
        }
        for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
            this.lines += rowAt(groups, i).write(out);
        }
    }

    spelling(reference: string): string {
        const path = item(reference, this.scopes);
        const name = simple(path);
        if (name === null) {
            return reference;
        }
        let selected = name;
        if (this.local(path, name)) {
            if (this.locals.lookup(name) !== null) {
                selected = concat("self::", name);
            }
        } else {
            const key = this.names.lookup(path);
            if (key === null) {
                return reference;
            }
            const alias = rowAt(this.choices, key).name;
            if (alias === null) {
                return reference;
            }
            selected = alias;
        }
        if (path === reference) {
            return selected;
        }
        return concat(selected, sliceUnits(reference, unitLength(path), unitLength(reference)) ?? "");
    }
}

// A group is measured in resolved pieces, without looking at an assembled Rust file.
// Stop at the first forced break or the next separator after the group closes.
function fits(entries: List<Part>, values: List<string>, tail: string, position: uint32, column: uint32): boolean {
    if (rowAt(entries, position).multiline) {
        return false;
    }
    const last = rowAt(entries, position).last;
    const limit = rowAt(entries, position).limit;
    let width = column + length16(rowAt(values, position));
    for (let i = position + 1; i <= rowCount(entries); i += 1) {
        if (width > 100 || (i === last + 1 && limit !== 0 && width > column + limit)) {
            return false;
        }
        const text: borrow<string> = i === rowCount(entries) ? tail : rowAt(entries, i).before;
        const newline = findUnits(text, "\n", 0);
        if (newline !== null) {
            return i > last && width + length16(sliceUnits(text, 0, newline) ?? "") <= 100;
        }
        width += length16(text);
        if (i === rowCount(entries)) {
            break;
        }
        if (rowAt(entries, i).multiline && i <= last) {
            return false;
        }
        const edge: borrow<Boundary | null> = rowAt(entries, i).boundary;
        if (i > last && edge !== null && (is<BetweenItems>(edge.edge) || is<CloseGroup>(edge.edge))) {
            return width + 1 <= 100;
        }
        width += length16(rowAt(values, i));
    }
    return width <= 100;
}

class Lines {
    column: uint32;
    line: uint32;
    extra: uint32;
    levels: List<boolean>;
    constructor() {
        this.column = 0;
        this.line = 1;
        this.extra = 0;
        this.levels = createList<boolean>();
    }

    write(this: mut<Lines>, out: mut<TextPieces>, value: string): void {
        appendText(out, value);
        let first: uint32 = 0;
        while (true) {
            const newline = findUnits(value, "\n", first);
            if (newline === null) {
                break;
            }
            first = newline + 1;
            this.line += 1;
            this.column = 0;
        }
        this.column += first === 0 ? length16(value) : length16(sliceUnits(value, first, unitLength(value)) ?? "");
    }

    indent(this: mut<Lines>, out: mut<TextPieces>, depth: uint32): void {
        for (let i: uint32 = 0; i < depth + this.extra; i += 1) {
            appendText(out, "    ");
            this.column += 4;
        }
    }

    split(this: mut<Lines>, out: mut<TextPieces>, edge: Boundary, flat: string, expand: boolean): void {
        const kind: borrow<Edge> = edge.edge;
        if (is<ContinuationIndent>(kind)) {
            this.indent(out, 0);
            return;
        }
        if (is<OpenGroup>(kind)) {
            appendRow(this.levels, expand);
            if (expand) {
                this.extra += 1;
            }
        }
        const broken = is<CloseGroup>(kind) ? popRow(this.levels) : rowAt(this.levels, rowCount(this.levels) - 1);
        if (!broken) {
            return this.write(out, flat);
        }
        if (is<CloseGroup>(kind)) {
            this.extra -= 1;
        }
        const separator = edge.broken;
        if (separator === null) {
            return;
        }
        appendText(out, separator);
        appendText(out, "\n");
        this.line += 1;
        this.column = 0;
        if (is<BetweenItems>(kind) && kind.aligned) {
            this.extra -= 1;
            this.indent(out, edge.depth);
            this.extra += 1;
        } else {
            this.indent(out, edge.depth);
        }
        if (is<CloseGroup>(kind) && kind.brace) {
            this.write(out, "}");
        }
    }
}

export class Parts {
    applications: List<string>;
    private nesting: List<uint32>;
    private textRun: TextPieces;
    private entries: List<Part>;
    private bindings: List<string>;
    private shadows: List<string>;

    constructor() {
        this.applications = createList<string>();
        this.nesting = createList<uint32>();
        this.textRun = createText();
        this.entries = createList<Part>();
        this.bindings = createList<string>();
        this.shadows = createList<string>();
    }

    text(this: mut<Parts>, part: string): void {
        appendText(this.textRun, part);
    }

    private record(this: mut<Parts>, value: string, path: boolean): void {
        const before = finishText(this.textRun);
        appendRow(this.entries, new Part(before, value, path));
    }

    private point(this: mut<Parts>, kind: owned<Edge>, depth: uint32, flat: string, broken: string | null): void {
        const at = rowCount(this.entries);
        this.record(flat, false);
        editRow(this.entries, at).boundary = new Boundary(move(kind), depth, broken);
    }
    begin(this: mut<Parts>, depth: uint32, flat: string | null): uint32 {
        const first = rowCount(this.entries);
        this.point(new OpenGroup(), depth, flat ?? "", flat === null ? null : "");
        appendRow(this.nesting, depth);
        return first;
    }
    arms(this: mut<Parts>, depth: uint32): uint32 {
        const first = this.begin(depth, " ");
        editRow(this.entries, first).multiline = true;
        return first;
    }
    call(this: mut<Parts>, depth: uint32): uint32 {
        const first = this.begin(depth, "");
        editRow(this.entries, first).limit = 60;
        return first;
    }
    arm(this: mut<Parts>, depth: uint32): uint32 {
        const first = rowCount(this.entries);
        this.point(new OpenGroup(), depth, " ", " {");
        appendRow(this.nesting, depth);
        return first;
    }
    endArm(this: mut<Parts>, first: uint32): void {
        const depth = popRow(this.nesting);
        const last = rowCount(this.entries);
        editRow(this.entries, first).last = last;
        this.point(new CloseGroup(true), depth, ",", "");
    }
    alternatives(this: mut<Parts>, depth: uint32): uint32 {
        const first = this.begin(depth, " ");
        editRow(this.entries, first).limit = 50;
        return first;
    }
    otherwise(this: mut<Parts>): void {
        const depth: uint32 = rowAt(this.nesting, rowCount(this.nesting) - 1);
        this.point(new BetweenItems(true), depth, " ", "");
        this.text("} else {");
        this.point(new BetweenItems(false), depth, " ", "");
    }
    infix(this: mut<Parts>, operator: string): void {
        const depth: uint32 = rowAt(this.nesting, rowCount(this.nesting) - 1);
        this.point(new BetweenItems(false), depth, " ", "");
        this.text(operator);
        this.text(" ");
    }
    separator(this: mut<Parts>): void {
        const depth: uint32 = rowAt(this.nesting, rowCount(this.nesting) - 1);
        this.point(new BetweenItems(false), depth, ", ", ",");
    }
    end(this: mut<Parts>, first: uint32, flat: string, broken: string | null): void {
        const depth = popRow(this.nesting);
        const last = rowCount(this.entries);
        editRow(this.entries, first).last = last;
        this.point(new CloseGroup(false), depth, flat, broken);
    }
    mark(this: mut<Parts>, site: owned<Authored>): void {
        this.point(move(site), 0, "", "");
    }
    continuation(this: mut<Parts>): void {
        if (rowCount(this.nesting) !== 0) {
            this.point(new ContinuationIndent(), 0, "", "");
        }
    }

    path(this: mut<Parts>, path: string): void {
        const parameters = findUnits(path, "::<", 0);
        if (parameters !== null) {
            const owner = sliceUnits(path, 0, parameters);
            const argumentsText = sliceUnits(path, parameters, unitLength(path));
            if (owner !== null && argumentsText !== null) {
                this.path(owner);
                this.text(argumentsText);
                return;
            }
        }
        if (findUnits(path, "<", 0) !== null || findUnits(path, " ", 0) !== null || findUnits(path, "(", 0) !== null) {
            this.text(path);
            return;
        }
        if (
            startsAt(path, 0, "crate::") ||
            startsAt(path, 0, "tsonic_runtime::") ||
            startsAt(path, 0, "std::") ||
            startsAt(path, 0, "core::") ||
            startsAt(path, 0, "alloc::")
        ) {
            this.record(path, true);
        } else {
            this.text(path);
        }
    }

    shadow(this: mut<Parts>, name: string): void {
        appendRow(this.shadows, name);
    }

    bind(this: mut<Parts>, name: string): void {
        appendRow(this.bindings, name);
    }

    slot(this: mut<Parts>): uint32 {
        const index = rowCount(this.entries);
        this.record("", false);
        return index;
    }

    fill(this: mut<Parts>, index: uint32, text: owned<string>): void {
        editRow(this.entries, index).value = text;
    }

    private collect(imports: mut<Imports>): void {
        for (let i: uint32 = 0; i < rowCount(this.shadows); i += 1) {
            imports.shadow(rowAt(this.shadows, i));
        }
        for (let i: uint32 = 0; i < rowCount(this.bindings); i += 1) {
            imports.bind(rowAt(this.bindings, i));
        }
        for (let i: uint32 = 0; i < rowCount(this.entries); i += 1) {
            const part = rowAt(this.entries, i);
            if (part.path) {
                imports.refer(part.value);
            }
        }
    }

    private append(
        this: mut<Parts>,
        out: mut<TextPieces>,
        imports: Imports | null,
        lines: mut<Lines>,
        sites: mut<List<Authored>>,
    ): void {
        let values = createList<string>();
        for (let i: uint32 = 0; i < rowCount(this.entries); i += 1) {
            const part = rowAt(this.entries, i);
            const value = part.path && imports !== null ? imports.spelling(part.value) : part.value;
            appendRow(values, value);
        }
        const tail = finishText(this.textRun);
        for (let i: uint32 = 0; i < rowCount(this.entries); i += 1) {
            const part = rowAt(this.entries, i);
            lines.write(out, part.before);
            const value = rowAt(values, i);
            const edge: borrow<Boundary | null> = part.boundary;
            if (edge === null) {
                lines.write(out, value);
            } else if (is<Authored>(edge.edge)) {
                const origin: borrow<Authored> = edge.edge;
                let site = new Authored(lines.line, origin.word, origin.declaration, origin.write, origin.item);
                site.union = origin.union;
                appendRow(sites, move(site));
            } else {
                const expand = is<OpenGroup>(edge.edge) && !fits(this.entries, values, tail, i, lines.column);
                lines.split(out, edge, value, expand);
            }
        }
        lines.write(out, tail);
    }

    full(this: mut<Parts>): string {
        if (rowCount(this.entries) === 0) {
            return finishText(this.textRun);
        }
        let out = createText();
        let lines = new Lines();
        let sites = createList<Authored>();
        this.append(out, null, lines, sites);
        return finishText(out);
    }

    render(
        this: mut<Parts>,
        prefix: string,
        header: string,
        definitions: owned<Parts | null>,
        scopes: ImportNames,
    ): Rendered {
        let imports = new Imports(prefix, scopes);
        this.collect(imports);
        if (definitions !== null) {
            definitions.collect(imports);
        }
        let out = createText();
        let lines = new Lines();
        let sites = createList<Authored>();
        lines.write(out, header);
        imports.write(out);
        lines.line += imports.lines;
        this.append(out, imports, lines, sites);
        if (definitions !== null) {
            definitions.append(out, imports, lines, sites);
        }
        return new Rendered(finishText(out), move(sites));
    }
}

export class Rendered {
    readonly text: string;
    authored: List<Authored>;

    constructor(text: owned<string>, authored: owned<List<Authored>>) {
        this.text = text;
        this.authored = move(authored);
    }
}
