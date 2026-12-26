// The settings of a package: the fields of `tsonic.json`, their defaults and their rules.
import { reservedLibraryReason } from "@index";
import { FileText, Findings } from "../output/finding";
import { Fields } from "./fields";
import { cleaned, holds, replaced, staysInside, within } from "./paths";
import { read } from "./read";
import { ListValue, ObjectValue, Span, TextValue, Value, Wrong, placeOf } from "./value";

export const settingsName = "tsonic.json";
const outputPattern = "out/{target}";

export function defaultOutput(target: string): string { return replaced(outputPattern, "{target}", target); }

export class Settings {
    readonly file: FileText;
    // The logical path of the module `main`, with the place of the field.
    readonly main: TextValue | null;
    readonly targets: Targets;
    readonly layout: Layout;
    readonly uses: Uses;

    constructor(file: owned<FileText>, main: owned<TextValue | null>, targets: owned<Targets>, layout: Layout, uses: owned<Uses>) {
        this.file = move(file);
        this.main = move(main);
        this.targets = move(targets);
        this.layout = layout;
        this.uses = move(uses);
    }

    isFor(target: string): boolean {
        for (const name of this.targets.names) if (name === target) return true;
        return false;
    }
}

// Where the file of a target and a native file are, for the path of a module without its ending.
export class Patterns implements ImplicitlyCopyable {
    readonly files: string;
    readonly native: string;

    constructor(files: string, native: string) {
        this.files = files;
        this.native = native;
    }
}

// Folders are paths from the folder of the package.
export class Layout implements ImplicitlyCopyable {
    readonly source: string;
    readonly output: string;
    readonly patterns: Patterns;

    constructor(source: string, output: string, patterns: Patterns) {
        this.source = source;
        this.output = output;
        this.patterns = patterns;
    }
}

// The name of a library, the modules whose names need no import, and those that no other package can import.
export class Uses {
    readonly name: string | null;
    readonly ambient: TextValue[];
    readonly internal: TextValue[];

    constructor(name: string | null, ambient: owned<TextValue[]>, internal: owned<TextValue[]>) {
        this.name = name;
        this.ambient = move(ambient);
        this.internal = move(internal);
    }

    // Whether only the package itself can import a module.
    keeps(module: string): boolean {
        for (const row of this.internal) if (`${row.text}.ts` === module) return true;
        return false;
    }
}

export class Targets {
    readonly names: string[];
    readonly at: Span;

    constructor(names: owned<string[]>, at: Span) {
        this.names = move(names);
        this.at = at;
    }
}

function nameOf(fields: mut<Fields>): string | null {
    const name = fields.text("name");
    if (name === null) return null;
    const reason = reservedLibraryReason(name.text);
    if (reason !== null) fields.refuse(name.at, reason);
    const first = name.text.split("/")[0];
    if (first.isEmpty || first === "." || first === "..") fields.refuse(name.at, "The name of a library cannot begin like a path.");
    return name.text;
}

function targetName(name: string): boolean {
    let first = true;
    for (const code of name) {
        const letter = code >= "a".code && code <= "z".code;
        if (!letter && (first || (code !== "-".code && (code < "0".code || code > "9".code)))) return false;
        first = false;
    }
    return !first;
}

function addTarget(fields: mut<Fields>, names: mut<string[]>, name: string, at: Span): void {
    if (!targetName(name)) fields.refuse(at, "The name of a target has small letters, digits and -, and begins with a letter.");
    for (const other of names) if (other === name) fields.refuse(at, `The target ${name} is there twice.`);
    names.add(name);
}

function listed(fields: mut<Fields>, list: ListValue): string[] {
    let names: string[] = [];
    for (const item of list.items) {
        if (is<TextValue>(item)) addTarget(fields, names, item.text, item.at);
        else fields.refuse(placeOf(item), "The name of a target is a text.");
    }
    return move(names);
}

// The targets of a package, and the fields of one of them in `own`.
function targetsOf(fields: mut<Fields>, target: string, own: mut<Value | null>): Targets {
    const at = fields.place("targets");
    const value = fields.take("targets");
    const given = value !== null;
    let names: string[] = [];
    if (value === null) fields.refuse(at, "The field targets is missing.");
    else if (is<ListValue>(value)) names = listed(fields, value);
    else if (is<ObjectValue>(value)) {
        let object = move(value);
        for (const entry of object.fields) addTarget(fields, names, entry.key, object.names[entry.key]);
        own = object.fields.remove(target);
    } else fields.refuse(at, "The field targets is a list of names or an object.");
    if (given && names.count === 0) fields.refuse(at, "A package has at least one target.");
    return new Targets(move(names), at);
}

// A text with each placeholder at most once, and with those that it needs. `otherwise` is one that was looked at before.
function pattern(fields: mut<Fields>, name: string, otherwise: string, path: boolean, target: boolean): string {
    const at = fields.place(name);
    const value = fields.text(name);
    if (value === null) return cleaned(otherwise);
    const text = value.text;
    const paths = text.split("{path}").count - 1;
    const targets = text.split("{target}").count - 1;
    const rest = replaced(replaced(text, "{path}", ""), "{target}", "");
    const wanted: uint32 = path ? 1 : 0;
    const right = paths === wanted && (targets === 1 || (targets === 0 && !target)) && !rest.contains("{") && !rest.contains("}");
    if (!right || !staysInside(text)) fields.refuse(at, `The field ${name} is a path with the placeholders that it allows.`);
    return cleaned(text);
}

function sourceOf(fields: mut<Fields>): string {
    const value = fields.text("source");
    if (value === null) return "src";
    if (!staysInside(value.text)) fields.refuse(value.at, "The field source is a folder inside of the package.");
    return cleaned(value.text);
}

function layoutOf(fields: mut<Fields>, own: mut<Fields>, target: string): Layout {
    const source = sourceOf(fields);
    const files = pattern(fields, "files", "{path}.{target}", true, true);
    const native = pattern(fields, "native", "{path}", true, false);
    const common = pattern(fields, "output", outputPattern, false, false);
    const at = own.has("output") ? own.place("output") : fields.place("output");
    const output = replaced(pattern(own, "output", common, false, false), "{target}", target);
    const inside = !source.isEmpty && holds(source, output);
    if (output.isEmpty || inside || holds(output, source)) own.refuse(at, "The field output is a folder that is apart from the package itself and its sources.");
    return new Layout(source, output, new Patterns(files, native));
}

function mainOf(fields: mut<Fields>, source: string): TextValue | null {
    const main = fields.text("main");
    if (main === null) return null;
    const path = cleaned(main.text);
    if (staysInside(main.text) && path !== source && holds(source, path) && path.endsWith(".ts")) return new TextValue(within(source, path), main.at);
    fields.refuse(main.at, "The field main is the path of a file in the folder of the sources that ends in .ts.");
    return null;
}

// Names of modules, each once.
function modulesIn(fields: mut<Fields>, field: string): TextValue[] {
    const rows = fields.texts(field);
    let known = new Set<string>();
    for (const row of rows) if (!known.add(row.text)) fields.refuse(row.at, `The module ${row.text} is there twice.`);
    return move(rows);
}

function internalOf(fields: mut<Fields>, name: string | null): TextValue[] {
    const at = fields.place("internal");
    const rows = modulesIn(fields, "internal");
    if (rows.count > 0 && name === null) fields.refuse(at, "Only a package with a name has modules that others cannot import.");
    for (const row of rows) {
        const plain = staysInside(row.text) && cleaned(row.text) === row.text;
        if (!plain) fields.refuse(row.at, "A module is written as its path in the folder of the sources, without .ts.");
    }
    return move(rows);
}

export function noFields(): Fields {
    return new Fields(new ObjectValue(new Map<string, Value>(), new Map<string, Span>(), new Span(0, 0)), "");
}

function ownFields(fields: mut<Fields>, value: owned<Value | null>, target: string, at: Span): Fields {
    if (value !== null) {
        if (is<ObjectValue>(value)) return new Fields(move(value), `${target}.`);
        fields.refuse(placeOf(value), `The settings of ${target} are an object.`);
    }
    return new Fields(new ObjectValue(new Map<string, Value>(), new Map<string, Span>(), at), `${target}.`);
}

// Reads `tsonic.json`. Every mistake goes to the findings, and then there is no result. `own` gets the fields of the target
// that is built. The target itself has to read them.
export function readSettings(file: owned<FileText>, target: string, own: mut<Fields>, findings: mut<Findings>): Settings | null {
    const value = read(file.text);
    if (is<Wrong>(value)) {
        findings.wrong(file, value);
        return null;
    }
    let fields = new Fields(move(value), "");
    let chosen: Value | null = null;
    const targets = targetsOf(fields, target, chosen);
    own = ownFields(fields, move(chosen), target, targets.at);
    const name = nameOf(fields);
    const layout = layoutOf(fields, own, target);
    const main = mainOf(fields, layout.source);
    const ambient = modulesIn(fields, "ambient");
    const uses = new Uses(name, move(ambient), internalOf(fields, name));
    fields.finish();
    fields.absorb(own);
    if (!findings.fields(file, fields)) return null;
    return new Settings(move(file), move(main), move(targets), layout, move(uses));
}
