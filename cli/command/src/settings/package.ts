// The settings of a package: the fields of `tsonic.json`, their defaults and their rules.
import { reservedLibraryReason } from "@index";
import { FileText, Findings } from "../output/finding";
import { Fields } from "./fields";
import { cleaned, holds, replaced, staysInside, within } from "./paths";
import { read } from "./read";
import { ListValue, ObjectValue, Span, TextValue, Value, Wrong, placeOf } from "./value";

export const settingsName = "tsonic.json";
const outputPattern = "out/{target}";

export class Settings {
    readonly file: FileText;
    // The logical path of the module `main`, with the place of the field.
    readonly main: TextValue | null;
    readonly targets: Targets;
    readonly layout: Layout;
    readonly uses: Uses;

    constructor(
        file: owned<FileText>,
        main: owned<TextValue | null>,
        targets: owned<Targets>,
        layout: Layout,
        uses: owned<Uses>,
    ) {
        this.file = move(file);
        this.main = move(main);
        this.targets = move(targets);
        this.layout = layout;
        this.uses = move(uses);
    }

    isFor(target: string): boolean {
        for (const name of this.targets.names) {
            if (name === target) {
                return true;
            }
        }
        return false;
    }
}

// Folders are paths from the folder of the package.
export class Layout implements Copy {
    readonly source: string;
    readonly output: string;
    readonly files: string;

    constructor(source: owned<string>, output: owned<string>, files: owned<string>) {
        this.source = source;
        this.output = output;
        this.files = files;
    }
}

export class Archive implements Copy {
    readonly linux: string | null;
    readonly macos: string | null;

    constructor(linux: owned<string | null>, macos: owned<string | null>) {
        this.linux = linux;
        this.macos = macos;
    }
}

function archivePath(fields: mut<Fields>, system: string): string | null {
    const path = fields.text(system);
    if (path === null) {
        return null;
    }
    const text: borrow<string> = path.text;
    if (staysInside(text) && !cleaned(text).isEmpty() && !text.contains(":") && !text.contains("\0")) {
        return cleaned(text);
    }
    fields.refuse(path.at, "An archive is a file inside the declaring package.");
    return null;
}

function archivesOf(fields: mut<Fields>): Map<string, Archive> {
    let result = new Map<string, Archive>();
    let table = fields.object("archives");
    if (table === null) {
        return move(result);
    }
    const keys = table.names();
    for (const key of keys) {
        if (key.isEmpty()) {
            const at = table.place(key);
            table.refuse(at, "An archive needs a name.");
        }
        let row = table.object(key);
        if (row === null) {
            continue;
        }
        if (!row.has("linux") && !row.has("macos")) {
            const at = table.place(key);
            table.refuse(at, "An archive needs at least one system.");
        }
        const linux = archivePath(row, "linux");
        const macos = archivePath(row, "macos");
        row.finish();
        table.absorb(row);
        result.set(key, new Archive(linux, macos));
    }
    fields.absorb(table);
    return move(result);
}

export class Slash {
    readonly module: TextValue;
    readonly exported: TextValue;

    constructor(module: owned<TextValue>, exported: owned<TextValue>) {
        this.module = move(module);
        this.exported = move(exported);
    }
}

function slashOf(fields: mut<Fields>): Slash | null {
    let object = fields.object("slash");
    if (object === null) {
        return null;
    }
    for (const key of ["module", "export"]) {
        if (!object.has(key)) {
            const at = object.place(key);
            object.refuse(at, `Missing slash.${key}.`);
        }
    }
    const module = object.text("module");
    const exported = object.text("export");
    object.finish();
    fields.absorb(object);
    if (module === null || exported === null) {
        return null;
    }
    return new Slash(move(module), move(exported));
}

export class Profile {
    readonly list: Span | null;
    readonly autoImport: TextValue[];
    readonly slash: Slash | null;

    constructor(fields: mut<Fields>) {
        this.list = fields.has("autoImport") ? fields.place("autoImport") : null;
        this.autoImport = modulesIn(fields, "autoImport");
        this.slash = slashOf(fields);
    }
}

// The name of a library, the modules whose names need no import, and those that no other package can import.
export class Uses {
    readonly name: string | null;
    readonly profile: Profile;
    readonly internal: TextValue[];
    readonly archives: Map<string, Archive>;

    constructor(
        name: owned<string | null>,
        profile: owned<Profile>,
        internal: owned<TextValue[]>,
        archives: owned<Map<string, Archive>>,
    ) {
        this.name = name;
        this.profile = move(profile);
        this.internal = move(internal);
        this.archives = move(archives);
    }

    // Whether only the package itself can import a module.
    keeps(module: string): boolean {
        for (const row of this.internal) {
            if (`${row.text}.ts` === module) {
                return true;
            }
        }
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

export function libraryNameIssue(name: string): string | null {
    const first = name.split("/")[0];
    if (first.isEmpty() || first === "." || first === "..") {
        return "The name of a library cannot begin like a path.";
    }
    return reservedLibraryReason(name);
}

function nameOf(fields: mut<Fields>): string | null {
    const name = fields.text("name");
    if (name === null) {
        return null;
    }
    const reason = libraryNameIssue(name.text);
    if (reason !== null) {
        fields.refuse(name.at, reason);
    }
    return name.text;
}

function targetName(name: string): boolean {
    let first = true;
    for (const character of name) {
        const code = character.code;
        const letter = code >= char("a").code && code <= char("z").code;
        if (!letter && (first || (code !== char("-").code && (code < char("0").code || code > char("9").code)))) {
            return false;
        }
        first = false;
    }
    return !first;
}

function addTarget(fields: mut<Fields>, names: mut<string[]>, name: string, at: Span): void {
    if (!targetName(name)) {
        fields.refuse(at, "The name of a target has small letters, digits and -, and begins with a letter.");
    }
    for (const other of names) {
        if (other === name) {
            fields.refuse(at, `The target ${name} is there twice.`);
        }
    }
    names.push(name);
}

function listed(fields: mut<Fields>, list: ListValue): string[] {
    let names: string[] = [];
    for (const item of list.items) {
        if (is<TextValue>(item)) {
            addTarget(fields, names, item.text, item.at);
        } else {
            fields.refuse(placeOf(item), "The name of a target is a text.");
        }
    }
    return move(names);
}

// The targets of a package, and the fields of one of them in `own`.
function targetsOf(fields: mut<Fields>, target: string, own: mut<Value | null>): Targets {
    const at = fields.place("targets");
    const value = fields.take("targets");
    const given = value !== null;
    let names: string[] = [];
    if (value === null) {
        fields.refuse(at, "The field targets is missing.");
    } else if (is<ListValue>(value)) {
        names = listed(fields, value);
    } else if (is<ObjectValue>(value)) {
        let object = move(value);
        for (const entry of object.fields) {
            addTarget(fields, names, entry.key, object.names[entry.key]);
        }
        own = object.fields.remove(target);
    } else {
        fields.refuse(at, "The field targets is a list of names or an object.");
    }
    if (given && names.len() === 0) {
        fields.refuse(at, "A package has at least one target.");
    }
    return new Targets(move(names), at);
}

// A text with each placeholder at most once, and with those that it needs. `otherwise` is one that was looked at before.
function pattern(fields: mut<Fields>, name: string, otherwise: string, module: boolean): string {
    const at = fields.place(name);
    const value = fields.text(name);
    if (value === null) {
        return cleaned(otherwise);
    }
    const text: borrow<string> = value.text;
    const paths = text.split("{path}").len() - 1;
    const targets = text.split("{target}").len() - 1;
    const rest = replaced(replaced(text, "{path}", ""), "{target}", "");
    const wanted: uint32 = module ? 1 : 0;
    const right =
        paths === wanted && (targets === 1 || (targets === 0 && !module)) && !rest.contains("{") && !rest.contains("}");
    if (!right || !staysInside(text)) {
        fields.refuse(at, `The field ${name} is a path with the placeholders that it allows.`);
    }
    return cleaned(text);
}

function sourceOf(fields: mut<Fields>): string {
    const value = fields.text("source");
    if (value === null) {
        return "src";
    }
    if (!staysInside(value.text)) {
        fields.refuse(value.at, "The field source is a folder inside of the package.");
    }
    return cleaned(value.text);
}

function layoutOf(fields: mut<Fields>, own: mut<Fields>, target: string): Layout {
    const source = sourceOf(fields);
    const files = pattern(fields, "files", "{path}.{target}", true);
    const common = pattern(fields, "output", outputPattern, false);
    const at = own.has("output") ? own.place("output") : fields.place("output");
    const output = replaced(pattern(own, "output", common, false), "{target}", target);
    const inside = !source.isEmpty() && holds(source, output);
    if (output.isEmpty() || inside || holds(output, source)) {
        own.refuse(at, "The field output is a folder that is apart from the package itself and its sources.");
    }
    return new Layout(source, output, files);
}

function mainOf(fields: mut<Fields>, source: string): TextValue | null {
    const main = fields.text("main");
    if (main === null) {
        return null;
    }
    const path = cleaned(main.text);
    if (staysInside(main.text) && path !== source && holds(source, path) && path.endsWith(".ts")) {
        return new TextValue(within(source, path), main.at);
    }
    fields.refuse(main.at, "The field main is the path of a file in the folder of the sources that ends in .ts.");
    return null;
}

// Names of modules, each once.
function modulesIn(fields: mut<Fields>, field: string): TextValue[] {
    const rows = fields.texts(field);
    let known = new Set<string>();
    for (const row of rows) {
        if (!known.insert(row.text)) {
            fields.refuse(row.at, `The module ${row.text} is there twice.`);
        }
    }
    return move(rows);
}

function internalOf(fields: mut<Fields>, name: string | null): TextValue[] {
    const at = fields.place("internal");
    const rows = modulesIn(fields, "internal");
    if (rows.len() > 0 && name === null) {
        fields.refuse(at, "Only a package with a name has modules that others cannot import.");
    }
    for (const row of rows) {
        const plain = staysInside(row.text) && cleaned(row.text) === row.text;
        if (!plain) {
            fields.refuse(row.at, "A module is written as its path in the folder of the sources, without .ts.");
        }
    }
    return move(rows);
}

export function noFields(): Fields {
    return new Fields(new ObjectValue(new Map<string, Value>(), new Map<string, Span>(), new Span(0, 0)), "");
}

function ownFields(fields: mut<Fields>, value: owned<Value | null>, target: string, at: Span): Fields {
    if (value !== null) {
        if (is<ObjectValue>(value)) {
            return new Fields(move(value), `${target}.`);
        }
        fields.refuse(placeOf(value), `The settings of ${target} are an object.`);
    }
    return new Fields(new ObjectValue(new Map<string, Value>(), new Map<string, Span>(), at), `${target}.`);
}

// Reads `tsonic.json`. Every mistake goes to the findings, and then there is no result. `own` gets the fields of the target
// that is built. The target itself has to read them.
export function readSettings(
    file: owned<FileText>,
    target: string,
    own: mut<Fields>,
    findings: mut<Findings>,
): Settings | null {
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
    const profile = new Profile(fields);
    const internal = internalOf(fields, name);
    const uses = new Uses(name, move(profile), move(internal), archivesOf(fields));
    fields.finish();
    fields.absorb(own);
    if (!findings.fields(file, fields)) {
        return null;
    }
    return new Settings(move(file), move(main), move(targets), layout, move(uses));
}
