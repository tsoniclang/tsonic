import { TextIndex } from "@base/text/text-index";
import { type borrow, type mut, type uint32, Error } from "@platform/core";
import { type List, appendRow, createList, editRow, rowAt, rowCount } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, startsAt, unitLength } from "@platform/strings";
import { type TextPieces, appendText, createText, finishText } from "@platform/unicode";
import { concat } from "../platform/format.js";

// A path refers to the item, including its module. An associated member
// stays after its owner. A reserved slot for a parameter is plain text.
class Part {
    readonly before: string;
    value: string;
    readonly path: boolean;

    constructor(before: string, value: string, path: boolean) {
        this.before = before;
        this.value = value;
        this.path = path;
    }
}

class Choice {
    path: string;
    readonly name: string;
    conflict: boolean;

    constructor(path: string, name: string) {
        this.path = path;
        this.name = name;
        this.conflict = false;
    }
}

// Keep the original spelling for unsupported paths such as a provider
// expression. A generated item has one owning source module.
function item(path: string, scopes: TextIndex): string {
    if (startsAt(path, 0, "crate::")) {
        let at: uint32 = 7;
        for (;;) {
            const end = findUnits(path, "::", at);
            if (end === null) {
                return path;
            }
            const scope = sliceUnits(path, 0, end) ?? path;
            if (scopes.lookup(scope) !== null) {
                const member = findUnits(path, "::", end + 2);
                return member === null ? path : (sliceUnits(path, 0, member) ?? path);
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

class Group {
    readonly parent: string;
    names: List<string>;
    width: uint32;

    constructor(parent: string) {
        this.parent = parent;
        this.names = createList<string>();
        this.width = unitLength(parent) + 7;
    }

    add(this: mut<Group>, name: string): void {
        this.width += unitLength(name) + 2;
        appendRow(this.names, name);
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
        for (let i: uint32 = 0; i < count; i += 1) {
            if (wrap) {
                appendText(out, "\n    ");
            } else if (i !== 0) {
                appendText(out, ", ");
            }
            appendText(out, rowAt(this.names, i));
            if (wrap) {
                appendText(out, ",");
            }
        }
        appendText(out, wrap ? "\n};\n" : "};\n");
        return wrap ? count + 2 : 1;
    }
}

class Imports {
    private readonly scopes: borrow<TextIndex, scopes>;
    private readonly prefix: string;
    private names: TextIndex;
    private choices: List<Choice>;
    private reserved: TextIndex;
    private locals: TextIndex;
    lines: uint32;

    constructor(prefix: string, scopes: TextIndex) {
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
        const key = this.names.intern(name);
        if (key === null) {
            throw new Error("Rust import name limit");
        }
        if (key === rowCount(this.choices)) {
            appendRow(this.choices, new Choice(path, name));
        } else if (rowAt(this.choices, key).path !== path) {
            let current = editRow(this.choices, key);
            const runtime = startsAt(path, 0, "tsonic_runtime::");
            const previous = startsAt(current.path, 0, "tsonic_runtime::");
            if (!current.conflict && runtime && startsAt(current.path, 0, "crate::")) {
                current.path = path;
            } else if (!previous || !startsAt(path, 0, "crate::")) {
                current.conflict = true;
            }
        }
    }

    write(this: mut<Imports>, out: mut<TextPieces>): void {
        let parents = new TextIndex(0xffff_fff0);
        let groups = createList<Group>();
        for (let i: uint32 = 0; i < rowCount(this.choices); i += 1) {
            const choice = rowAt(this.choices, i);
            if (choice.conflict || this.reserved.lookup(choice.name) !== null) {
                continue;
            }
            const end = unitLength(choice.path) - unitLength(choice.name) - 2;
            const parent = sliceUnits(choice.path, 0, end) ?? "";
            const key = parents.intern(parent);
            if (key === null) {
                throw new Error("Rust import group limit");
            }
            if (key === rowCount(groups)) {
                appendRow(groups, new Group(parent));
            }
            editRow(groups, key).add(choice.name);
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
        if (this.locals.lookup(name) !== null) {
            return reference;
        }
        if (!this.local(path, name)) {
            const key = this.names.lookup(name);
            if (
                key === null ||
                rowAt(this.choices, key).conflict ||
                rowAt(this.choices, key).path !== path ||
                this.reserved.lookup(name) !== null
            ) {
                return reference;
            }
        }
        if (path === reference) {
            return name;
        }
        return concat(name, sliceUnits(reference, unitLength(path), unitLength(reference)) ?? "");
    }
}

export class Parts {
    private textRun: TextPieces;
    private entries: List<Part>;
    private bindings: List<string>;
    private shadows: List<string>;

    constructor() {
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
        this.textRun = createText();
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

    fill(this: mut<Parts>, index: uint32, text: string): void {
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

    private append(out: mut<TextPieces>, imports: Imports | null): void {
        for (let i: uint32 = 0; i < rowCount(this.entries); i += 1) {
            const part = rowAt(this.entries, i);
            appendText(out, part.before);
            appendText(out, part.path && imports !== null ? imports.spelling(part.value) : part.value);
        }
        appendText(out, finishText(this.textRun));
    }

    full(): string {
        if (rowCount(this.entries) === 0) {
            return finishText(this.textRun);
        }
        let out = createText();
        this.append(out, null);
        return finishText(out);
    }

    render(prefix: string, header: string, definitions: Parts | null, scopes: TextIndex): Rendered {
        let imports = new Imports(prefix, scopes);
        this.collect(imports);
        if (definitions !== null) {
            definitions.collect(imports);
        }
        let out = createText();
        appendText(out, header);
        imports.write(out);
        this.append(out, imports);
        if (definitions !== null) {
            definitions.append(out, imports);
        }
        return new Rendered(finishText(out), imports.lines);
    }
}

export class Rendered {
    readonly text: string;
    readonly lines: uint32;

    constructor(text: string, lines: uint32) {
        this.text = text;
        this.lines = lines;
    }
}
