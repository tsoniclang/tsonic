import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import { type float64, type ImplicitlyCopyable, invalidRange, isUint32, move, type mut, type uint32 } from "@platform/core";
import { createFloatCodec, packFloat } from "@platform/ieee";
import { TextIndex } from "@base/text/text-index";
import { appendRow, createList, type List, rowCount } from "@platform/list";
import { Entry, type External, type Module } from "@program/rows/boundary";
import { Reach } from "@program/targets/reach";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { ModuleKey } from "@source/project";
import { plain } from "./layout/model/shape.js";
import { emitProject, type JavaScriptEmission } from "./project/emission.js";
import { conversionOf } from "./selection/conversion.js";
import { accessOf, formOf, LibraryExport, places } from "./selection/library.js";
import { ExportName, JavaScriptOptions, profileMain, profileWorker } from "./selection/options.js";
import { FloatLiteral, keywordNull, TextLiteral, TruthLiteral } from "./tree/literal.js";

// For a caller in JavaScript: positions and texts, and objects that another function of this file returned.

// Nothing after this file asks whether a position is an unsigned number of 32 bits.
function position(value: uint32): uint32 {
    if (!isUint32(value)) invalidRange("Invalid position");
    return value;
}

export function createOptions(worker: boolean): JavaScriptOptions { return new JavaScriptOptions(worker ? profileWorker : profileMain); }

export function selectName(options: mut<JavaScriptOptions>, root: uint32, name: string): void {
    options.select(new ExportName(new Id<ModuleKey>(position(root)), name));
}

export function selectEntry(options: mut<JavaScriptOptions>, entry: uint32): void { options.select(new Id<Entry>(position(entry))); }

// A function without a body: its id, its package, its module, the offset there, its name, whether its first input is its
// object, whether that is plain data, and how a native file gets its inputs.
export class ExternalSite implements ImplicitlyCopyable {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly declaringClass: string | null;
    readonly constructs: boolean;
    readonly method: boolean;
    readonly plain: boolean;
    readonly locations: boolean;
    readonly arity: uint32;

    constructor(program: Program, external: External) {
        const module: Module = program.rows.modules.at(external.module);
        const loans = places(program, external);
        const inputs = external.signature.inputs;
        this.id = external.rules.id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = program.site(external.origin).start;
        this.name = external.name;
        const owner = external.declaringClass;
        this.declaringClass = owner === null ? null : program.rows.nameOfDeclaration(owner);
        this.constructs = external.constructs();
        this.method = external.signature.receiver;
        this.plain = this.method && plain(program, program.rows.inputs.at(program.rows.pool.at(inputs, 0)).type);
        this.locations = loans !== 0;
        this.arity = inputs.count + loans;
    }
}

// Before a caller selects exports, any entry of a library may be a host root.
function hostSites(program: Program): Uint32Vector {
    let entries = createList<Entry>();
    const main = program.main;
    if (main !== null) {
        const row = program.rows.instances.at(main);
        appendRow(entries, new Entry(row.module, row.name, main));
    } else {
        for (let i: uint32 = 0; i < program.rows.entries.count(); i += 1) {
            appendRow(entries, program.rows.entries.at(new Id<Entry>(i)));
        }
    }
    const reach = new Reach(program, entries);
    let hosts = zeros(program.rows.externals.count());
    for (let i: uint32 = 0; i < reach.externals.count(); i += 1) hosts.replace(reach.externals.at(i).position, 1);
    return move(hosts);
}

// Each function once, although one with type parameters has a row for every application.
export function externals(program: Program): List<ExternalSite> {
    let result = createList<ExternalSite>();
    const hosts = rowCount(program.kernels.launches) === 0 ? null : hostSites(program);
    let known = new TextIndex(0xffff_fff0);
    for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) {
        const row = program.rows.externals.at(new Id<ExternalKey>(position));
        if (row.rules.effects.device !== null && hosts !== null && hosts.at(position) === 0) continue;
        const number = known.intern(row.rules.id);
        if (number !== null && number === rowCount(result)) appendRow(result, new ExternalSite(program, row));
    }
    return move(result);
}

// How the output reaches the function with this id. Its conversions follow with `linkValue`.
export function linkFunction(options: mut<JavaScriptOptions>, id: string, form: string, specifier: string, access: string, name: string): void {
    const found = accessOf(access);
    options.links.add(id, formOf(form), new LibraryExport(specifier, found, name));
}

// The function of the last link is a static one of the class that the link names.
export function linkStatic(options: mut<JavaScriptOptions>, name: string): void { options.links.inside(name); }

// The next conversion of the last function or field: one for each input, then one for the result, each followed by its parts.
export function linkValue(options: mut<JavaScriptOptions>, name: string, parts: uint32): void {
    options.links.convert(conversionOf(name, position(parts)));
}

// A class of plain data. Its fields follow.
export function linkObject(options: mut<JavaScriptOptions>, id: string): void { options.links.object(id); }

// The next field, whose conversion follows. An optional one is passed only if it is not `null`.
export function linkField(options: mut<JavaScriptOptions>, name: string, optional: boolean): void { options.links.field(name, optional, null); }

// Fields that the program does not see and that always have one value.
export function linkText(options: mut<JavaScriptOptions>, name: string, value: string): void { options.links.field(name, false, new TextLiteral(value)); }
export function linkTruth(options: mut<JavaScriptOptions>, name: string, value: boolean): void { options.links.field(name, false, new TruthLiteral(value)); }
export function linkNothing(options: mut<JavaScriptOptions>, name: string): void { options.links.field(name, false, keywordNull); }
export function linkNumber(options: mut<JavaScriptOptions>, name: string, value: float64): void {
    let codec = createFloatCodec();
    const bits = packFloat(codec, value, false);
    options.links.field(name, false, new FloatLiteral(bits.high, bits.low, false));
}

export function emitJavaScript(program: Program, options: JavaScriptOptions): JavaScriptEmission {
    return emitProject(program, options);
}
