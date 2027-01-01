import type { Selection } from "@program/targets/publication/select";
import { Host } from "@program/targets/control/bodies";
import {
    type RuntimeRole,
    roleTaskBackground,
    roleTaskSuspend,
    roleFailureHost,
    roleFailureClaim,
    roleMemoryList,
    roleMemoryArray,
    roleSimdPack,
    roleSimdLanes,
    roleSimdLoad,
    roleSimdStore,
    roleSimdGather,
} from "@source/facts";

import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { IdList } from "@base/identity/list";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import type { JavaScriptRequest } from "./request.js";
import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "@platform/list";
import type { External } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import { Supply } from "@program/targets/supply";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { concat } from "../platform/format.js";
import type { TypeId } from "@types/rows/type-rows";
import { ObjectShape, replaceable, type Shapes } from "../layout/model/shape.js";
import type { FloatLiteral, Keyword, TextLiteral, TruthLiteral } from "../tree/literal.js";
import { type Conversion, ConversionCheck, Conversions, convertSpread, present, unknown } from "./conversion.js";
import { codeProvider, inBody } from "./diagnostic.js";
import {
    type RuntimeFunction,
    runtimeHost,
    runtimeClaim,
    runtimeCopyLanes,
    runtimeStoreLanes,
} from "../runtime/catalog.js";
import { NativeValues } from "./native.js";

// How a function without a body is called.
class LinkForm implements ImplicitlyCopyable {
    readonly label: string;
    // The function is in a native file. Its conversions follow from the types.
    readonly native: boolean;

    constructor(label: string, native: boolean) {
        this.label = label;
        this.native = native;
    }

    same(other: LinkForm): boolean {
        return this.label === other.label;
    }
}

// How a function is reached.
class LinkAccess implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: LinkAccess): boolean {
        return this.label === other.label;
    }
}

export type { LinkAccess, LinkForm };

export const formNative = new LinkForm("native", true);
export const formNativeNew = new LinkForm("native new", true);
const formFunction = new LinkForm("function", false);
export const formNew = new LinkForm("new", false);
export const formRead = new LinkForm("read", false);
export const formWrite = new LinkForm("write", false);
// The constructor of a class of plain data. The output makes the object.
export const formMake = new LinkForm("make", false);

export const accessNamed = new LinkAccess("named");
export const accessMember = new LinkAccess("member");
// A member of the first input.
export const accessObject = new LinkAccess("object");

export function formOf(text: string): LinkForm {
    if (text === formNative.label) {
        return formNative;
    }
    if (text === formNativeNew.label) {
        return formNativeNew;
    }
    if (text === formFunction.label) {
        return formFunction;
    }
    if (text === formNew.label) {
        return formNew;
    }
    if (text === formRead.label) {
        return formRead;
    }
    if (text === formWrite.label) {
        return formWrite;
    }
    if (text === formMake.label) {
        return formMake;
    }
    throw unknown("form of a link", text);
}

export function accessOf(text: string): LinkAccess {
    if (text === accessNamed.label) {
        return accessNamed;
    }
    if (text === accessMember.label) {
        return accessMember;
    }
    if (text === accessObject.label) {
        return accessObject;
    }
    throw unknown("access of a link", text);
}

// The export of a module, or a member of the first input. The specifier is the one that an output module uses.
export class LibraryExport implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly access: LinkAccess;
    readonly name: string;

    constructor(specifier: string, access: LinkAccess, name: string) {
        this.specifier = specifier;
        this.access = access;
        this.name = name;
    }
}

export class FunctionLink implements ImplicitlyCopyable {
    // The id of the declaration.
    readonly id: string;
    readonly form: LinkForm;
    readonly target: LibraryExport;
    // The name of a static function, if the target is its class.
    readonly member: string | null;
    // The number of its conversions among those of all functions and fields.
    readonly owner: uint32;

    constructor(id: string, form: LinkForm, target: LibraryExport, member: string | null, owner: uint32) {
        this.id = id;
        this.form = form;
        this.target = target;
        this.member = member;
        this.owner = owner;
    }

    // Whether it makes an object. The target is the class then.
    constructs(): boolean {
        return this.form.same(formNew) || this.form.same(formNativeNew) || this.form.same(formMake);
    }
}

export type Fixed = TextLiteral | FloatLiteral | TruthLiteral | Keyword;

// A field of plain data. A fixed one always has the same value for the library, and the program does not see it.
export class FieldLink implements ImplicitlyCopyable {
    readonly name: string;
    // It is not passed if it is `null`.
    readonly optional: boolean;
    readonly fixed: Fixed | null;
    // The number of its conversion, like that of a function.
    readonly owner: uint32;

    constructor(name: string, optional: boolean, fixed: Fixed | null, owner: uint32) {
        this.name = name;
        this.optional = optional;
        this.fixed = fixed;
        this.owner = owner;
    }
}

// The fields of a class of plain data, as positions from `first` up to `last`.
export class ObjectLink implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly last: uint32;

    constructor(first: uint32, last: uint32) {
        this.first = first;
        this.last = last;
    }
}

// The links of the caller, in the order in which they were added.
export class SuppliedLinks {
    functions: List<FunctionLink>;
    fields: List<FieldLink>;
    // The id of each class of plain data, and the position of its first field.
    objects: List<string>;
    starts: Uint32Vector;
    conversions: List<Conversion>;
    // Where the conversions of a function or a field begin.
    owners: Uint32Vector;

    constructor() {
        this.functions = createList<FunctionLink>();
        this.fields = createList<FieldLink>();
        this.objects = createList<string>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.conversions = createList<Conversion>();
        this.owners = new Uint32Vector(0xffff_ffff);
    }

    // The next conversions belong to something new.
    private begin(this: mut<SuppliedLinks>): uint32 {
        this.owners.append(rowCount(this.conversions));
        return this.owners.count() - 1;
    }

    // The end of the conversions of a function or a field.
    end(owner: uint32): uint32 {
        const next = owner + 1;
        return next < this.owners.count() ? this.owners.at(next) : rowCount(this.conversions);
    }

    add(this: mut<SuppliedLinks>, id: string, form: LinkForm, target: LibraryExport): void {
        const owner = this.begin();
        appendRow(this.functions, new FunctionLink(id, form, target, null, owner));
    }

    // The last function is a static one of the class that it names.
    inside(this: mut<SuppliedLinks>, name: string): void {
        const count = rowCount(this.functions);
        if (count === 0) {
            throw new Error("A static function without a link");
        }
        const last: FunctionLink = rowAt(this.functions, count - 1);
        replaceRow(this.functions, count - 1, new FunctionLink(last.id, last.form, last.target, name, last.owner));
    }

    convert(this: mut<SuppliedLinks>, conversion: Conversion): void {
        if (this.owners.count() === 0) {
            throw new Error("A conversion without a function or field");
        }
        appendRow(this.conversions, conversion);
    }

    object(this: mut<SuppliedLinks>, id: string): void {
        appendRow(this.objects, id);
        this.starts.append(rowCount(this.fields));
    }

    field(this: mut<SuppliedLinks>, name: string, optional: boolean, fixed: Fixed | null): void {
        if (rowCount(this.objects) === 0) {
            throw new Error("A field without a class");
        }
        const owner = this.begin();
        appendRow(this.fields, new FieldLink(name, optional, fixed, owner));
    }
}

// How many of the inputs and the result are places. Only a native file can have one.
export function places(program: Program, external: External): uint32 {
    const signature = external.signature;
    let result: uint32 = replaceable(program.types, signature.result, signature.content.local()) ? 1 : 0;
    for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
        const input = program.input(program.at(signature.inputs, position));
        if (replaceable(program.types, input.type, input.content.local())) {
            result += 1;
        }
    }
    return result;
}

// The links of the functions that the output uses, in the order of their first use, and all classes of plain data.
export class FunctionLinks {
    private rows: List<FunctionLink>;
    private fields: List<FieldLink>;
    conversions: Conversions;
    // By function or field: the position of its first conversion.
    private owners: Uint32Vector;
    private objects: TextIndex;
    private starts: Uint32Vector;
    readonly native: NativeValues;
    // By external function: the position of its row plus one.
    private positions: Uint32Vector;

    constructor(program: Program, selection: Selection, shapes: Shapes, supplied: SuppliedLinks) {
        this.rows = createList<FunctionLink>();
        this.conversions = new Conversions();
        this.owners = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < supplied.owners.count(); position += 1) {
            this.owners.append(supplied.owners.at(position));
        }
        for (let position: uint32 = 0; position < rowCount(supplied.conversions); position += 1) {
            this.conversions.add(rowAt(supplied.conversions, position));
        }
        this.fields = createList<FieldLink>();
        for (let position: uint32 = 0; position < rowCount(supplied.fields); position += 1) {
            const field = rowAt(supplied.fields, position);
            appendRow(this.fields, field);
            if (
                !this.conversions.measure(
                    supplied.owners.at(field.owner),
                    supplied.end(field.owner),
                    field.fixed === null ? 1 : 0,
                )
            ) {
                throw new Error(concat("Invalid conversion for field ", field.name));
            }
        }
        this.objects = new TextIndex(0xffff_fff0);
        this.starts = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < rowCount(supplied.objects); position += 1) {
            const known = this.objects.intern(rowAt(supplied.objects, position));
            if (known === null || known !== position) {
                throw new Error("A class of plain data that is linked twice");
            }
            this.starts.append(supplied.starts.at(position));
        }
        this.starts.append(rowCount(supplied.fields));
        this.native = new NativeValues(program, selection, shapes, this.conversions);
        this.positions = zeros(program.externals());
    }

    at(external: ExternalId): FunctionLink {
        const position = this.positions.at(external.position);
        if (position === 0) {
            throw new Error("A function without a body that was not found before");
        }
        return rowAt(this.rows, position - 1);
    }

    // Whether the output uses the export itself, without a function of its own.
    direct(program: Program, id: ExternalId): boolean {
        const link = this.at(id);
        if (!link.form.same(formNative) || !link.target.access.same(accessNamed) || link.member !== null) {
            return false;
        }
        const external = program.external(id);
        if (external.rules.effects.mayFail) {
            return false;
        }
        const signature = external.signature;
        if (
            this.native.changes(signature.result) &&
            !replaceable(program.types, signature.result, signature.content.local())
        ) {
            return false;
        }
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            const input = program.input(program.at(signature.inputs, position));
            if (this.native.changes(input.type) && !replaceable(program.types, input.type, input.content.local())) {
                return false;
            }
        }
        return true;
    }

    field(position: uint32): FieldLink {
        return rowAt(this.fields, position);
    }

    // The class of plain data with this id.
    object(id: string | null): ObjectLink {
        const position = id === null ? null : this.objects.lookup(id);
        if (position === null) {
            throw new Error("A class of plain data without a link");
        }
        return new ObjectLink(this.starts.at(position), this.starts.at(position + 1));
    }

    // Adds a link. The result is false if its conversions are not exactly those of so many values.
    add(
        this: mut<FunctionLinks>,
        external: ExternalId,
        supplied: SuppliedLinks,
        position: uint32,
        values: uint32,
    ): boolean {
        const link = rowAt(supplied.functions, position);
        appendRow(this.rows, link);
        this.positions.replace(external.position, rowCount(this.rows));
        return this.conversions.measure(supplied.owners.at(link.owner), supplied.end(link.owner), values);
    }

    // Check data classes on demand. A class may hold another value of the same type.
    private fieldsFit(program: Program, shapes: Shapes, type: TypeId, check: mut<ConversionCheck>): boolean {
        if (!shapes.closed(type)) {
            return false;
        }
        const shape = shapes.at(type);
        if (!is<ObjectShape>(shape)) {
            return false;
        }
        const id = shape.external();
        if (id === null || this.objects.lookup(id) === null) {
            return false;
        }
        const link = this.object(id);
        let visible: uint32 = 0;
        for (let i = link.first; i < link.last; i += 1) {
            const supplied = this.field(i);
            if (supplied.fixed === null) {
                visible += 1;
            }
        }
        if (visible !== shape.fields.count) {
            return false;
        }
        for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
            const field = program.field(program.at(shape.fields, i));
            let matched = false;
            for (let j = link.first; j < link.last; j += 1) {
                const supplied = this.field(j);
                if (supplied.name !== field.name) {
                    continue;
                }
                if (matched || supplied.fixed !== null) {
                    return false;
                }
                matched = true;
                const payload = supplied.optional ? present(program, field.type) : field.type;
                check.add(payload, this.first(supplied.owner));
            }
            if (!matched) {
                return false;
            }
        }
        return true;
    }

    fits(
        program: Program,
        shapes: Shapes,
        external: External,
        link: FunctionLink,
        check: mut<ConversionCheck>,
    ): boolean {
        if (link.form.native) {
            return true;
        }
        const signature = external.signature;
        if (link.form.same(formMake)) {
            check.object(signature.result);
        } else {
            let at = this.first(link.owner);
            for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
                if (i === 0 && link.target.access.same(accessObject)) {
                    continue;
                }
                const type = program.input(program.at(signature.inputs, i)).type;
                if (this.conversions.at(at).kind.same(convertSpread)) {
                    if (i + 1 !== signature.inputs.count || !shapes.closed(type)) {
                        return false;
                    }
                    if (!check.elements(shapes.at(type), at)) {
                        return false;
                    }
                } else {
                    check.add(type, at);
                }
                at = this.conversions.after(at);
            }
            check.add(signature.result, at);
        }
        while (check.fits(program, shapes, this.conversions)) {
            if (check.data.count() === 0) {
                return true;
            }
            const data = check.data.pop();
            if (!this.fieldsFit(program, shapes, data, check)) {
                return false;
            }
        }
        return false;
    }

    // The first conversion of a function or a field.
    first(owner: uint32): uint32 {
        return this.owners.at(owner);
    }
}

// How many conversions a link needs, or null if its form does not fit the function.
function wanted(program: Program, external: External, link: FunctionLink): uint32 | null {
    const count = external.signature.inputs.count;
    const access = link.target.access;
    const object = access.same(accessObject);
    // The output makes plain data itself, so its constructor has no first input.
    if (link.form.same(formMake)) {
        return object && link.member === null && places(program, external) === 0 ? 0 : null;
    }
    if (object && (count === 0 || link.member !== null)) {
        return null;
    }
    if (link.form.native) {
        return 0;
    }
    if (places(program, external) !== 0) {
        return null;
    }
    const inputs = object ? count - 1 : count;
    if (link.form.same(formRead)) {
        return inputs === 0 ? 1 : null;
    }
    if (link.form.same(formWrite)) {
        return inputs === 1 && (object || access.same(accessMember)) ? 2 : null;
    }
    return inputs + 1;
}

// Whether a native file would get a task that somebody else owns. It cannot have the `Promise` of one, because the task is
// waited for once.
function lendsTask(program: Program, external: External, native: NativeValues): boolean {
    const signature = external.signature;
    for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
        const input = program.input(program.at(signature.inputs, position));
        if (!input.content.owned() && !input.content.mutable() && native.holdsTask(input.type)) {
            return true;
        }
    }
    return false;
}

// The adapter supplies a selected frame or storage of the closed result shape.
export function needsAdapter(key: RuntimeRole): boolean {
    return (
        roleTaskBackground.same(key) ||
        roleTaskSuspend.same(key) ||
        roleMemoryList.same(key) ||
        roleMemoryArray.same(key) ||
        roleSimdLoad.same(key) ||
        roleSimdGather.same(key)
    );
}

// The command and the emitter both use the checked operation key.
export function provided(key: RuntimeRole): RuntimeFunction | null {
    if (roleSimdPack.same(key) || roleSimdLanes.same(key)) {
        return runtimeCopyLanes;
    }
    if (roleSimdStore.same(key)) {
        return runtimeStoreLanes;
    }
    if (roleFailureHost.same(key)) {
        return runtimeHost;
    }
    if (roleFailureClaim.same(key)) {
        return runtimeClaim;
    }
    return null;
}

export function runtimeProblem(external: External): string | null {
    const key = external.rules.effects.runtime;
    if (external.rules.effects.foreign !== null) {
        return "JavaScript cannot call a foreign archive";
    }
    if (key === null || needsAdapter(key) || provided(key) !== null) {
        return null;
    }
    return concat("No JavaScript runtime operation for ", key.key);
}

// The link of every function without a body that is used. The demand names the first use.
export function selectLinks(
    request: JavaScriptRequest,
    shapes: Shapes,
    supplied: SuppliedLinks,
): FunctionLinks | Refusal {
    const program: borrow<Program> = request.program;
    const used: borrow<IdList<ExternalKey>> = request.externals;
    let ids = createList<string>();
    for (let position: uint32 = 0; position < rowCount(supplied.functions); position += 1) {
        appendRow(ids, rowAt(supplied.functions, position).id);
    }
    const supply = new Supply(program, used, ids);
    let links = new FunctionLinks(program, request.selection, shapes, supplied);
    let check = new ConversionCheck(program.types.count());
    for (let position: uint32 = 0; position < used.count(); position += 1) {
        const id = used.at(position);
        const external = program.external(id);
        const effects = external.rules.effects;
        const unsupported = runtimeProblem(external);
        if (unsupported !== null) {
            return providerRefusal(request, position, unsupported);
        }
        if (effects.runtime !== null) {
            continue;
        }
        const found = supply.at(position);
        let problem: string | null = null;
        if (found === null) {
            problem = " has no JavaScript provider";
            for (let i: uint32 = 0; i < external.rules.parameterCount(); i += 1) {
                const rule = external.rules.parameter(i);
                const executor = rule.executor;
                if (rule.calls.foreign && executor !== null && executor.fresh) {
                    problem = " has no JavaScript provider to run a job on another thread";
                    break;
                }
            }
        } else if (supply.repeated(position)) {
            problem = " has two links";
        } else {
            const link = rowAt(supplied.functions, found);
            const count = wanted(program, external, link);
            if (
                count === null ||
                !links.add(id, supplied, found, count) ||
                !links.fits(program, shapes, external, link, check)
            ) {
                problem = " has a link that does not fit its inputs";
            } else if (link.form.native && lendsTask(program, external, links.native)) {
                problem = " gets a task that it does not own";
            }
        }
        if (problem === null) {
            continue;
        }
        return providerRefusal(request, position, concat(external.name, problem));
    }
    return move(links);
}

// Reader and backend refusals use the same requesting operation.
export function providerRefusal(request: JavaScriptRequest, position: uint32, message: string): Refusal {
    const demand = rowAt(request.selection.facts.demand, request.providerUses.at(position));
    const issue = request.selection.facts.providerIssue(request.program, demand, message);
    let refusal = new Refusal(codeProvider, issue.reason, issue.site);
    refusal.related = issue.related;
    return demand.body === null
        ? refusal
        : inBody(request.program, request.selection.body(demand.body, new Host()), refusal);
}
