import {
    type float64,
    type ImplicitlyCopyable,
    invalidRange,
    is,
    isUint32,
    move,
    type mut,
    type origins,
    type uint32,
} from "@platform/core";
import { createFloatCodec, packFloat } from "@platform/ieee";
import { appendRow, createList, type List } from "@platform/list";
import type { External, Module } from "@program/rows/boundary";
import type { Assembly, Program } from "@program/rows/program";
import type { NativeSlots } from "@source/facts";
import { SelectionIssue } from "@program/targets/control/select";
import { JavaScriptChoices, type JavaScriptRequest, prepare } from "./selection/request.js";
import { locations, plain } from "./layout/model/shape.js";
import { emitProject, type JavaScriptEmission } from "./project/emission.js";
import { conversionOf } from "./selection/conversion.js";
import { accessOf, formOf, LibraryExport, places } from "./selection/library.js";
import { JavaScriptOptions, profileMain, profileWorker } from "./selection/options.js";
import { FloatLiteral, keywordNull, TextLiteral, TruthLiteral } from "./tree/literal.js";

// For a caller in JavaScript: positions and texts, and objects that another function of this file returned.

// Nothing after this file asks whether a position is an unsigned number of 32 bits.
function position(value: uint32): uint32 {
    if (!isUint32(value)) {
        invalidRange("Invalid position");
    }
    return value;
}

export function javaScriptSlots(): NativeSlots {
    return locations;
}

export function createOptions(worker: boolean): JavaScriptOptions {
    return new JavaScriptOptions(worker ? profileWorker : profileMain);
}

export function createChoices(): JavaScriptChoices {
    return new JavaScriptChoices();
}

export function selectName(choices: mut<JavaScriptChoices>, root: uint32, name: string): void {
    choices.name(position(root), name);
}

export function selectEntry(choices: mut<JavaScriptChoices>, entry: uint32): void {
    choices.entry(position(entry));
}

// Keep the checked union tag private to the compiler. The host reads
// one of two nullable fields without knowing any internal type id.
export class JavaScriptPreparation {
    readonly request: origins<JavaScriptRequest | null, assembly>;
    readonly issue: SelectionIssue | null;

    constructor(assembly: mut<Assembly>, choices: JavaScriptChoices) {
        const result = prepare(assembly, choices);
        if (is<SelectionIssue>(result)) {
            this.issue = result;
            this.request = null;
        } else {
            this.request = move(result);
            this.issue = null;
        }
    }
}

export function prepareJavaScript(
    assembly: mut<Assembly>,
    choices: JavaScriptChoices,
): origins<JavaScriptPreparation, assembly> {
    return new JavaScriptPreparation(assembly, choices);
}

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
    readonly runtime: string | null;
    readonly foreign: boolean;

    constructor(program: Program, external: External) {
        const module: Module = program.module(external.module);
        const loans = places(program, external, true);
        const inputs = external.signature.inputs;
        this.id = external.rules.id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = program.site(external.origin).start;
        this.name = external.name;
        const owner = external.declaringClass;
        this.declaringClass = owner === null ? null : program.name(owner);
        this.constructs = external.constructs();
        this.method = external.signature.receiver;
        this.plain = this.method && plain(program, program.input(program.at(inputs, 0)).type);
        this.locations = places(program, external, false) !== 0;
        this.arity = inputs.count + loans;
        const role = external.rules.effects.runtime;
        this.runtime = role === null ? null : role.key;
        this.foreign = external.rules.effects.foreign !== null;
    }
}

// One site per selected host application. Several applications can share one provider.
export function externals(request: JavaScriptRequest): List<ExternalSite> {
    let result = createList<ExternalSite>();
    for (let i: uint32 = 0; i < request.externals.count(); i += 1) {
        const row = request.program.external(request.externals.at(i));
        appendRow(result, new ExternalSite(request.program, row));
    }
    return move(result);
}

// How the output reaches the function with this id. Its conversions follow with `linkValue`.
export function libraryExport(specifier: string, access: string, name: string): LibraryExport {
    return new LibraryExport(specifier, accessOf(access), name);
}

export function linkFunction(options: mut<JavaScriptOptions>, id: string, form: string, target: LibraryExport): void {
    options.links.add(id, formOf(form), target);
}

// The function of the last link is a static one of the class that the link names.
export function linkStatic(options: mut<JavaScriptOptions>, name: string): void {
    options.links.inside(name);
}

// The next conversion of the last function or field: one for each input, then one for the result, each followed by its parts.
export function linkValue(options: mut<JavaScriptOptions>, name: string, parts: uint32): void {
    options.links.convert(conversionOf(name, position(parts)));
}

// A class of plain data. Its fields follow.
export function linkObject(options: mut<JavaScriptOptions>, id: string): void {
    options.links.object(id);
}

// The next field, whose conversion follows. An optional one is passed only if it is not `null`.
export function linkField(options: mut<JavaScriptOptions>, name: string, optional: boolean): void {
    options.links.field(name, optional, null);
}

// Fields that the program does not see and that always have one value.
export function linkText(options: mut<JavaScriptOptions>, name: string, value: string): void {
    options.links.field(name, false, new TextLiteral(value));
}
export function linkTruth(options: mut<JavaScriptOptions>, name: string, value: boolean): void {
    options.links.field(name, false, new TruthLiteral(value));
}
export function linkNothing(options: mut<JavaScriptOptions>, name: string): void {
    options.links.field(name, false, keywordNull);
}
export function linkNumber(options: mut<JavaScriptOptions>, name: string, value: float64): void {
    let codec = createFloatCodec();
    const bits = packFloat(codec, value, false);
    options.links.field(name, false, new FloatLiteral(bits.word2, bits.word3, false));
}

export function emitJavaScript(request: JavaScriptRequest, options: JavaScriptOptions): JavaScriptEmission {
    return emitProject(request, options);
}
