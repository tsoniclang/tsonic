import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import { ModuleKey, PackageNames } from "../../source/project.js";
import type { Module } from "../rows/boundary.js";
import type { AliasName } from "../rows/program.js";
import { textOfType } from "./type-text.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { OrderedPositions } from "../../base/order/order.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, Error, is, type int32, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, replaceRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { scalarAt, sliceUnits, startsAt, unitLength } from "../../platform/strings.js";
import { appendScalar, appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import { hashPair } from "../../platform/words.js";
import type { ModuleId } from "../../source/project.js";
import { unitWidth } from "../../platform/text.js";
import {
    kindBoolean,
    kindChar,
    kindString,
    kindCallable,
    kindRecord,
    kindUnion,
    labelOf,
} from "../../types/domains/domains.js";
import { declaredField } from "../../types/domains/steps.js";
import {
    ClassType,
    ConstructorType,
    InterfaceType,
    Refinement,
    StaticValue,
    type TypeId,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import type { Entry, ExportedAlias } from "../rows/boundary.js";
import type { Program } from "../rows/program.js";

// Two streams let a short name grow without changing the names of its constituents.
class Code {
    first: uint32;
    second: uint32;
    published: boolean;

    constructor() {
        this.published = true;
        this.first = 0x243f6a88;
        this.second = 0x13198a2e;
    }

    word(this: mut<Code>, value: uint32): void {
        this.first = hashPair(this.first, value);
        this.second = hashPair(value, this.second);
    }

    text(this: mut<Code>, text: string): void {
        let at: uint32 = 0;
        while (true) {
            const scalar = scalarAt(text, at);
            if (scalar === null) {
                break;
            }
            this.word(scalar);
            at += unitWidth(scalar);
        }
        this.word(0x110000);
    }

    declaration(this: mut<Code>, program: Program, id: DeclarationId): void {
        const origin = program.rows.declarationOrigin(id);
        if (origin === null) {
            this.published = false;
            return;
        }
        const site = program.site(origin);
        const home = program.rows.modules.at(site.module);
        this.text(home.packageInstance);
        this.text(home.name);
        this.text(program.rows.nameOfDeclaration(id));
    }
}

function hexadecimal(text: mut<TextPieces>, word: uint32): void {
    let place: uint32 = 32;
    while (place > 0) {
        place -= 4;
        const digit = (word >> place) & 15;
        appendScalar(text, digit < 10 ? 48 + digit : 87 + digit);
    }
}

// Loan origins are part of the callable type. Local step numbers are not.
function origins(program: Program, type: TypeId, code: mut<Code>): void {
    const binding = program.types.resultBinding(type);
    code.text(binding.access.label);
    code.word(binding.count());
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const origin = binding.at(i);
        code.text(origin.access.label);
        code.text(origin.shape.label);
        code.word(origin.carried ? 1 : 0);
        code.word(origin.parameter ?? 0xffff_ffff);
        const stored = origin.stored;
        const source = stored === null ? null : declaredField(stored);
        if (source !== null) {
            code.word(0xffff_fffe);
            code.declaration(program, source);
        }
        code.word(origin.inputDepth ?? 0xffff_ffff);
        code.word(origin.fieldCount());
        for (let j: uint32 = 0; j < origin.fieldCount(); j += 1) {
            const step = binding.field(i, j);
            const field = declaredField(step);
            if (field !== null) {
                code.declaration(program, field);
            } else {
                code.text(program.types.stepName(step) ?? "");
            }
        }
    }
}

// Components of an interned type precede it. Nominal identity stops at the
// declaration and its arguments, so a recursive class never expands its fields.
class Codes {
    private first: Uint32Vector;
    private second: Uint32Vector;
    // Zero until the type and its constituents have a published identity.
    private digits: Uint32Vector;

    constructor(program: Program) {
        const count = program.types.count();
        this.first = zeros(count);
        this.second = zeros(count);
        this.digits = zeros(count);
        let known = new PairIndex();
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            let code = new Code();
            this.describe(program, type, code);
            if (!code.published) {
                continue;
            }
            this.digits.replace(i, 8);
            this.first.replace(i, code.first);
            this.second.replace(i, code.second);
            const prior = known.insert(code.first, 0, i);
            if (prior === null) {
                continue;
            }
            this.digits.replace(prior, 16);
            this.digits.replace(i, 16);
        }
    }

    collided(type: TypeId): boolean {
        return this.digits.at(type.position) === 16;
    }

    name(type: TypeId): string {
        if (this.digits.at(type.position) === 0) {
            throw new Error("The type has no published identity");
        }
        let text = createText();
        hexadecimal(text, this.first.at(type.position));
        if (this.collided(type)) {
            hexadecimal(text, this.second.at(type.position));
        }
        return finishText(text);
    }

    private compare(left: TypeId, right: TypeId): int32 {
        const a = this.first.at(left.position);
        const b = this.first.at(right.position);
        if (a !== b) {
            return a < b ? -1 : 1;
        }
        const x = this.second.at(left.position);
        const y = this.second.at(right.position);
        return x === y ? 0 : x < y ? -1 : 1;
    }

    private part(code: mut<Code>, type: TypeId): void {
        if (this.digits.at(type.position) === 0) {
            code.published = false;
        }
        code.word(this.first.at(type.position));
        code.word(this.second.at(type.position));
    }

    private describe(program: Program, type: TypeId, code: mut<Code>): void {
        const kind = program.types.kind(type);
        code.text(labelOf(kind));
        const shape = program.types.at(type).shape;
        if (is<ClassType>(shape)) {
            code.declaration(program, shape.declaration);
        }
        if (is<InterfaceType>(shape)) {
            code.declaration(program, shape.declaration);
        }
        if (is<ConstructorType>(shape)) {
            code.declaration(program, shape.declaration);
        }
        if (is<Refinement>(shape)) {
            const call = shape.call;
            this.part(code, shape.base);
            code.declaration(program, call.target);
            code.word(call.self === null ? 0 : 1);
            if (call.self !== null) {
                this.part(code, call.self);
            }
            code.word(call.actuals.count);
            for (let i: uint32 = 0; i < call.actuals.count; i += 1) {
                this.part(code, program.types.argument(call.actuals, i));
            }
            code.word(call.selection === null ? 0 : 1);
            if (call.selection !== null) {
                code.text(call.selection);
            }
            code.word(shape.inputs.count);
            for (let i: uint32 = 0; i < shape.inputs.count; i += 1) {
                this.part(code, program.types.argument(shape.inputs, i));
            }
        }
        if (is<StaticValue>(shape)) {
            this.part(code, shape.domain);
            const value = shape.payload;
            if (is<string>(value)) {
                code.text(value);
            } else {
                code.word(value.word0);
                code.word(value.word1);
                code.word(value.word2);
                code.word(value.word3);
            }
        }
        if (kind.same(kindUnion)) {
            const count = program.types.alternativeCount(type);
            const order = new OrderedPositions(count, (a, b) => {
                return this.compare(program.types.alternative(type, a), program.types.alternative(type, b));
            });
            code.word(count);
            for (let i: uint32 = 0; i < count; i += 1) {
                this.part(code, program.types.alternative(type, order.at(i)));
            }
        } else if (kind.same(kindCallable)) {
            const count = program.types.parameterCount(type);
            code.word(count);
            for (let i: uint32 = 0; i < count; i += 1) {
                const input = program.types.input(type, i);
                code.text(input.access.local().label);
                this.part(code, input.type);
            }
            this.part(code, program.types.resultType(type));
            origins(program, type, code);
        } else if (program.types.applied(type)) {
            const count = program.types.argumentCount(type);
            code.word(count);
            for (let i: uint32 = 0; i < count; i += 1) {
                if (kind.same(kindRecord)) {
                    code.text(program.types.fieldName(type, i));
                }
                this.part(code, program.types.argument(type, i));
            }
        }
    }
}

// A logical path never inherits a diagnostic or checkout prefix. A module
// component cannot navigate above its containing folder, even after stripping .ts.
function component(text: mut<TextPieces>, value: string): void {
    let first: uint32 = 0;
    let at: uint32 = 0;
    while (true) {
        const scalar = scalarAt(value, at);
        if (scalar === null || scalar === 47 || scalar === 92) {
            const part = sliceUnits(value, first, at);
            if (part === null) {
                throw new Error("Broken module component");
            }
            if (part === "" || part === "." || part === "..") {
                appendText(text, "_");
            } else {
                appendText(text, part);
            }
            if (scalar === null) {
                return;
            }
            appendScalar(text, 47);
            first = at + 1;
        }
        at += unitWidth(scalar);
    }
}

function logicalPath(home: Module, packageName: string): string {
    if (home.language()) {
        return "lang/library";
    }
    let text = createText();
    component(text, packageName);
    appendScalar(text, 47);
    const module: borrow<string> = home.name;
    const end = unitLength(module);
    const cut = end > 3 && startsAt(module, end - 3, ".ts");
    component(text, cut ? (sliceUnits(module, 0, end - 3) ?? module) : module);
    return finishText(text);
}

// Arguments can themselves be applications. Bound the work while composing,
// before a repeated argument can double the length at every level.
class Stem {
    text: TextPieces;
    remaining: uint32;
    constructor(base: string) {
        this.text = createText();
        this.remaining = 96;
        this.write(base);
    }
    private write(this: mut<Stem>, value: string): void {
        let at: uint32 = 0;
        while (this.remaining !== 0) {
            const scalar = scalarAt(value, at);
            if (scalar === null) {
                return;
            }
            appendScalar(this.text, scalar);
            at += unitWidth(scalar);
            this.remaining -= 1;
        }
    }
    part(this: mut<Stem>, value: string): void {
        this.write("_");
        this.write(value);
    }
    result(this: mut<Stem>): string {
        return finishText(this.text);
    }
}

function baseName(program: Program, type: TypeId): string {
    const kind = program.types.kind(type);
    const numeric = kind.domain();
    if (numeric !== null) {
        return numeric.name();
    }
    if (kind.same(kindBoolean)) {
        return "boolean";
    }
    if (kind.same(kindString)) {
        return "string";
    }
    if (kind.same(kindChar)) {
        return "char";
    }
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        return program.rows.nameOfDeclaration(shape.declaration);
    }
    if (is<InterfaceType>(shape)) {
        return program.rows.nameOfDeclaration(shape.declaration);
    }
    if (is<ConstructorType>(shape)) {
        return program.rows.nameOfDeclaration(shape.declaration);
    }
    if (is<StaticValue>(shape)) {
        return is<string>(shape.payload) ? "text" : textOfType(program, type);
    }
    if (kind.same(kindRecord)) {
        let name = new Stem("Record");
        for (let i: uint32 = 0; i < program.types.argumentCount(type) && name.remaining !== 0; i += 1) {
            name.part(program.types.fieldName(type, i));
        }
        return name.result();
    }
    return labelOf(kind);
}

function declaration(program: Program, type: TypeId): Origin | null {
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        return program.rows.declarationOrigin(shape.declaration);
    }
    if (is<InterfaceType>(shape)) {
        return program.rows.declarationOrigin(shape.declaration);
    }
    if (is<ConstructorType>(shape)) {
        return program.rows.declarationOrigin(shape.declaration);
    }
    return null;
}

// Break ties by source coordinates, never by the order in which types were requested.
function precedes(program: Program, left: Origin, right: Origin): boolean {
    const a = program.site(left);
    const b = program.site(right);
    const x = program.module(a.module);
    const y = program.module(b.module);
    const file = new ModuleKey(x.packageInstance, x.name, 0).compare(new ModuleKey(y.packageInstance, y.name, 0));
    return file !== 0 ? file < 0 : a.start < b.start;
}

function nominalApplication(program: Program, type: TypeId): boolean {
    return is<ClassType | InterfaceType>(program.types.at(type).shape) && program.types.argumentCount(type) !== 0;
}

function selectLocalAliases(program: Program, local: mut<Uint32Vector>, ambiguous: uint32): void {
    for (let i: uint32 = 0; i < program.rows.aliasNames.count(); i += 1) {
        const alias = program.rows.aliasNames.at(new Id<AliasName>(i));
        const origin = program.rows.declarationOrigin(alias.declaration);
        const old = local.at(alias.type.position);
        if (old !== 0 && nominalApplication(program, alias.type)) {
            local.replace(alias.type.position, ambiguous);
            continue;
        }
        const before =
            old === 0
                ? null
                : program.rows.declarationOrigin(program.rows.aliasNames.at(new Id<AliasName>(old - 1)).declaration);
        if (origin !== null && (before === null || precedes(program, origin, before))) {
            local.replace(alias.type.position, i + 1);
        }
    }
}

export class TypeNames {
    private paths: List<string>;
    private modules: List<ModuleId | null>;
    private short: List<string>;
    private stems: List<string>;
    private routines: List<string>;
    private codes: Codes;
    private roots: Uint32Vector;
    private primary: PairIndex;
    // Only unique applications have an entry. The value records visibility outside the home module.
    private applications: PairIndex;
    private aliases: List<ExportedAlias>;

    constructor(program: Program, entries: List<Entry>) {
        this.codes = new Codes(program);
        this.paths = createList<string>();
        this.modules = createList<ModuleId | null>();
        this.short = createList<string>();
        this.stems = createList<string>();
        this.routines = createList<string>();
        let instances = createList<string>();
        for (let i: uint32 = 0; i < program.modules(); i += 1) {
            appendRow(instances, program.module(new Id<ModuleKey>(i)).packageInstance);
        }
        const packages = new PackageNames(instances);
        for (let i: uint32 = 0; i < program.modules(); i += 1) {
            appendRow(this.paths, logicalPath(program.module(new Id<ModuleKey>(i)), packages.at(i)));
        }
        this.roots = zeros(program.rows.modules.count());
        this.primary = new PairIndex();
        this.applications = new PairIndex();
        this.aliases = createList<ExportedAlias>();
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            this.roots.replace(rowAt(entries, i).root.position, 1);
        }
        for (let i: uint32 = 0; i < program.rows.aliases.count(); i += 1) {
            const row = program.rows.aliases.at(new Id<ExportedAlias>(i));
            if (!this.selected(row.root)) {
                continue;
            }
            const index = this.primary.insert(row.type.position, 0, rowCount(this.aliases));
            if (index === null) {
                appendRow(this.aliases, row);
            } else {
                const previous = rowAt(this.aliases, index);
                if (precedes(program, row.origin, previous.origin)) {
                    replaceRow(this.aliases, index, row);
                }
            }
        }
        // One-based declaration positions. A second declaration makes a nominal application
        // ambiguous for every consumer, independently of export and import spellings.
        const ambiguous = program.rows.aliasNames.count() + 1;
        let local = zeros(program.types.count());
        selectLocalAliases(program, local, ambiguous);
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                appendRow<ModuleId | null>(this.modules, null);
                appendRow(this.short, "");
                appendRow(this.stems, "");
                continue;
            }
            let origin = declaration(program, type);
            let base = baseName(program, type);
            const position = local.at(i);
            const exported = position === ambiguous ? null : this.alias(type);
            const localAlias =
                position === 0 || position === ambiguous
                    ? null
                    : program.rows.aliasNames.at(new Id<AliasName>(position - 1));
            const application = localAlias !== null && nominalApplication(program, type);
            if (localAlias !== null && application) {
                this.applications.insert(i, 0, localAlias.exported || exported !== null ? 1 : 0);
            }
            const namedClass =
                application ||
                ((exported !== null || localAlias !== null) && is<ClassType>(program.types.at(type).shape));
            if ((origin === null || namedClass) && exported !== null) {
                base = exported.name;
                origin = exported.origin;
            } else if ((origin === null || namedClass) && localAlias !== null) {
                base = program.rows.nameOfDeclaration(localAlias.declaration);
                origin = program.rows.declarationOrigin(localAlias.declaration);
            }
            appendRow<ModuleId | null>(this.modules, origin === null ? null : program.site(origin).module);
            appendRow(this.short, base);
            const args: uint32 =
                !namedClass && program.types.applied(type) && !program.types.kind(type).same(kindRecord)
                    ? program.types.argumentCount(type)
                    : 0;
            if (args === 0) {
                appendRow(this.stems, base);
            } else {
                let stem = new Stem(base);
                for (let j: uint32 = 0; j < args && stem.remaining !== 0; j += 1) {
                    stem.part(this.type(program.types.argument(type, j)));
                }
                appendRow(this.stems, stem.result());
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const routine = program.instance(new Id<InstanceKey>(i));
            const args = routine.application.actuals;
            const owner = routine.application.owner;
            if (routine.name === "" && owner !== null) {
                let copy = new Stem("copy");
                copy.part(this.type(owner));
                appendRow(this.routines, copy.result());
            } else if (routine.name === "") {
                appendRow(this.routines, "initialize");
            } else if (args.count === 0) {
                appendRow(this.routines, routine.name);
            } else {
                let name = new Stem(routine.name);
                for (let j: uint32 = 0; j < args.count && name.remaining !== 0; j += 1) {
                    name.part(this.type(program.at(args, j)));
                }
                appendRow(this.routines, name.result());
            }
        }
    }

    path(module: ModuleId): borrow<string, this> {
        return rowAt(this.paths, module.position);
    }
    home(type: TypeId): ModuleId | null {
        return rowAt(this.modules, type.position);
    }
    plainType(type: TypeId): borrow<string, this> {
        return rowAt(this.short, type.position);
    }
    type(type: TypeId): borrow<string, this> {
        return rowAt(this.stems, type.position);
    }
    instance(id: InstanceId): borrow<string, this> {
        return rowAt(this.routines, id.position);
    }

    selected(root: ModuleId): boolean {
        return this.roots.at(root.position) !== 0;
    }
    code(type: TypeId): string {
        return this.codes.name(type);
    }
    collided(type: TypeId): boolean {
        return this.codes.collided(type);
    }

    applicationAlias(type: TypeId, from: ModuleId): string | null {
        const exported = this.applications.lookup(type.position, 0);
        if (exported === null) {
            return null;
        }
        const home = this.home(type);
        return exported !== 0 || (home !== null && home.same(from)) ? this.plainType(type) : null;
    }

    alias(type: TypeId): ExportedAlias | null {
        const index = this.primary.lookup(type.position, 0);
        if (index === null) {
            return null;
        }
        return rowAt(this.aliases, index);
    }
}
