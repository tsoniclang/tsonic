import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import { ClassLayout } from "@core/storage/layout";
import { type borrow, type ImplicitlyCopyable, is, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { boundReceiver } from "@source/external";
import {
    kindArray,
    kindCallable,
    kindError,
    kindList,
    kindSequence,
    kindSlice,
    kindTask,
    kindVoid,
} from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { foreignClassName } from "../layout/release.js";
import { nativeCount, typeName } from "../layout/shape.js";
import { NativeOrigins, loanForm, loanMaybe, loanPointer } from "../layout/loan.js";
import { onlyArm } from "../layout/union.js";
import { concat, decimal } from "../platform/format.js";
import { RuntimeName } from "../runtime/catalog.js";
import { SuppliedLinks } from "./links.js";
import { rawPointer } from "../layout/class.js";

// An input as the author of a native file writes it. `type` is empty if the type has no form there.
export class ExternalInput implements ImplicitlyCopyable {
    readonly convention: string;
    readonly type: string;

    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly projected: boolean;

    constructor(convention: string, type: string, callback: boolean, listOfCallbacks: boolean, projected: boolean) {
        this.projected = projected;
        this.listOfCallbacks = listOfCallbacks;
        this.callback = callback;
        this.convention = convention;
        this.type = type;
    }
}

// A function without a body: its id, where its declaration stands, and the types that a native file has to give it.
export class ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly declaringClass: string | null;
    readonly constructs: boolean;
    // Whether the first input is the object of a method.
    readonly method: boolean;
    readonly intrinsic: boolean;
    // Whether the runtime supplies the function by the rule of its declaration.
    readonly runtime: boolean;
    // Whether an error is expected.
    readonly fails: boolean;
    inputs: List<ExternalInput>;
    readonly result: ExternalInput;
    readonly providers: List<uint32>;
    readonly rawSpan: boolean;

    constructor(program: Program, names: SuppliedLinks, external: External) {
        const module = program.module(external.module);
        const signature = external.signature;
        this.id = external.rules.id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = program.site(external.origin).start;
        this.name = external.name;
        const owner = external.declaringClass;
        this.declaringClass = owner === null ? null : program.name(owner);
        this.constructs = external.constructs();
        const device = external.rules.effects.device;
        const role = device === null ? "" : (device.role ?? "");
        this.intrinsic = role === "fail" || role === "has";
        this.runtime = external.rules.effects.runtime !== null;
        this.method = signature.receiver;
        this.fails = external.rules.effects.mayFail;
        this.inputs = createList<ExternalInput>();
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            const input = program.input(program.at(signature.inputs, position));
            const first: uint32 = signature.receiver ? 1 : 0;
            if (position >= first && rowAt(external.rules.inputs.parameters, position - first).calls.kernel) {
                appendRow(this.inputs, new ExternalInput("imm", "Kernel", true, false, false));
                continue;
            }
            if (device !== null && position >= first && encodedField(program, input.type) !== null) {
                appendRow(
                    this.inputs,
                    new ExternalInput(
                        "imm",
                        nativeClass(program, names, external, input.type, "DeviceType"),
                        false,
                        false,
                        true,
                    ),
                );
                continue;
            }
            if (input.content.mutable() && program.types.kind(input.type).same(kindSlice)) {
                const item = signatureType(program, names, external, program.types.argument(input.type, 0));
                appendRow(this.inputs, new ExternalInput("imm", around("MutSpan", item), false, false, false));
                continue;
            }
            const owned = input.content.owned();
            const convention = owned ? "var" : input.content.mutable() ? "mut" : "imm";
            if (program.types.kind(input.type).same(kindCallable)) {
                const kind =
                    device === null ? callbackKind(program, external, position, input.type, owned) : "DeviceCallback";
                const available =
                    device !== null ||
                    (nativeCallback(program, names, input.type) && callableInput(external, position, owned));
                appendRow(
                    this.inputs,
                    new ExternalInput(owned ? "var" : "imm", available ? kind : "", true, false, false),
                );
                continue;
            }
            const callbacks =
                program.types.kind(input.type).same(kindList) &&
                program.types.kind(program.types.argument(input.type, 0)).same(kindCallable);
            const text = input.content.read()
                ? readType(program, names, external, input.type)
                : signatureType(program, names, external, input.type);
            // An inferred native parameter can receive a program class without naming it.
            const form = text === "" && program.classLayout(input.type) !== null ? argumentName(input.type) : text;
            appendRow(this.inputs, new ExternalInput(convention, form, false, callbacks, false));
        }
        if (device !== null && device.place) {
            appendRow(this.inputs, new ExternalInput("imm", "UInt32", false, false, false));
        }
        const callback = program.types.kind(signature.result).same(kindCallable);
        const span = program.types.kind(signature.result).same(kindSlice);
        const reference = !span && !signature.content.owned();
        const result =
            span && signature.content.mutable()
                ? around(
                      "MutSpan",
                      signatureType(program, names, external, program.types.argument(signature.result, 0)),
                  )
                : signatureType(program, names, external, signature.result);
        this.providers = resultProviders(program, external);
        this.rawSpan = span && (external.rules.effects.condition !== null || role === "read");
        this.result = new ExternalInput(reference ? "ref" : "", result, callback, false, false);
    }
}

function callbackKind(program: Program, external: External, position: uint32, type: TypeId, owned: boolean): string {
    const input = external.rules.input(position);
    const executor = input.executor;
    if (executor !== null) {
        return executor.fresh ? "Transfer" : "Entry";
    }
    const grant = input.bound;
    if (grant !== null && grant.same(boundReceiver)) {
        return "Transfer";
    }
    if (
        owned &&
        input.calls.later &&
        program.callableOnce(type) &&
        program.types.parameterCount(type) === 0 &&
        program.types.kind(program.types.resultType(type)).same(kindVoid)
    ) {
        return "DeferredCleanup";
    }
    return "Callback";
}

function callableInput(external: External, position: uint32, takes: boolean): boolean {
    if (takes) {
        return true;
    }
    const receiver = external.signature.receiver;
    if (receiver && position === 0) {
        return true;
    }
    const rule = rowAt(external.rules.inputs.parameters, receiver ? position - 1 : position);
    return !rule.retained && !rule.calls.later;
}

// Only source inputs can be loan providers.
function resultProviders(program: Program, external: External): List<uint32> {
    const signature = external.signature;
    let result = createList<uint32>();
    const binding = program.types.binding(signature.origins);
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const source = binding.at(i);
        if (!signature.content.owned() && source.fieldCount() !== 0) {
            continue;
        }
        const parameter = source.parameter;
        const offset: uint32 = signature.receiver ? 1 : 0;
        const position: uint32 = parameter === null ? 0 : parameter + offset;
        appendRow(result, position);
    }
    return move(result);
}

// A host wrapper can expose one encoded field to a native device operation.
export function encodedField(program: Program, type: TypeId): string | null {
    const layout = program.classLayout(type);
    if (layout === null || layout.form.external !== null) {
        return null;
    }
    let found: string | null = null;
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const field = program.field(program.at(layout.fields, i));
        const part = program.classLayout(field.type);
        if (part === null || !part.form.encoded) {
            continue;
        }
        if (found !== null) {
            return null;
        }
        found = field.name;
    }
    return found;
}

// A public field promised by a class declaration, at the field's own site.
export class ExternalField implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: string;
    readonly start: uint32;

    constructor(name: string, type: string, start: uint32) {
        this.name = name;
        this.type = type;
        this.start = start;
    }
}

// A class without bodies.
export class ExternalType {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly origins: NativeOrigins;
    // How many type arguments it has.
    readonly parameters: uint32;
    readonly identity: boolean;
    readonly receiver: string;
    fields: List<ExternalField>;

    constructor(program: Program, names: SuppliedLinks, id: string, layout: ClassLayout) {
        const site = program.site(layout.origin);
        const module = program.module(site.module);
        this.id = id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = site.start;
        this.name = layout.name;
        this.origins = new NativeOrigins(program, layout.type);
        this.parameters = program.types.argumentCount(layout.type);
        this.identity = layout.form.compares;
        this.receiver = nativeClass(program, names, layout, layout.type, structName(names, id, layout.name));
        this.fields = createList<ExternalField>();
        for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
            const field = program.field(program.at(layout.fields, i));
            if (field.restricted) {
                continue;
            }
            const origin = field.origin;
            const start = origin === null ? site.start : program.site(origin).start;
            appendRow(
                this.fields,
                new ExternalField(field.name, signatureType(program, names, layout, field.type), start),
            );
        }
    }
}

// A native trait cannot refer to a generated type or to the frame of an asynchronous result.
function nativeCallback(program: Program, names: SuppliedLinks, type: TypeId): boolean {
    const result = program.types.resultType(type);
    if (program.types.kind(result).same(kindTask) || signatureType(program, names, null, result) === "") {
        return false;
    }
    for (let position: uint32 = 0; position < program.types.parameterCount(type); position += 1) {
        const input = program.types.parameterType(type, position);
        if (program.types.kind(input).same(kindTask) || signatureType(program, names, null, input) === "") {
            return false;
        }
    }
    return true;
}

// A nullable loan carries the address of the arm, never a copy of its owner.
function readType(program: Program, names: SuppliedLinks, external: External, type: TypeId): string {
    const arm = onlyArm(program, type);
    if (arm === null || !loanForm(program, type, false).same(loanMaybe)) {
        return signatureType(program, names, external, type);
    }
    if (!loanForm(program, arm, false).same(loanPointer)) {
        return "";
    }
    const name = signatureType(program, names, external, arm);
    return name === "" ? "" : concat(concat("Optional[Pointer[", name), ", ImmUnsafeAnyOrigin]]");
}

function around(name: string, inside: string): string {
    return inside === "" ? "" : concat(concat(concat(name, "["), inside), "]");
}

// A program type can pass through a native generic without a name in its source.
// Only the same closed argument may stand for it at another position.
type NativeOwner = External | ClassLayout;

function actual(program: Program, external: NativeOwner, type: TypeId): boolean {
    const owner = is<ClassLayout>(external) ? external.type : external.application.owner;
    if (owner !== null) {
        for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
            if (type.same(program.types.argument(owner, i))) {
                return true;
            }
        }
    }
    if (is<ClassLayout>(external)) {
        return false;
    }
    const actuals = external.application.actuals;
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        if (type.same(program.at(actuals, i))) {
            return true;
        }
    }
    return false;
}

function argumentName(type: TypeId): string {
    return concat("@", decimal(type.position));
}

// Two classes without a body can bind one struct. A class that no file supplies keeps its declared name.
function structName(names: SuppliedLinks, id: string, declared: string): string {
    const link = names.typeOf(id);
    return link === null ? declared : link.name;
}

function nativeClass(
    program: Program,
    names: SuppliedLinks,
    external: NativeOwner | null,
    type: TypeId,
    name: string,
): string {
    const count = program.types.argumentCount(type);
    const origins = new NativeOrigins(program, type);
    if (count === 0 && !origins.reads && !origins.changes) {
        return name;
    }
    let text = concat(name, "[");
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i !== 0) {
            text = concat(text, ", ");
        }
        const part = program.types.argument(type, i);
        const value = nativeCount(program, part);
        const known = value === null ? signatureType(program, names, external, part) : decimal(value);
        text = concat(text, known === "" ? argumentName(part) : known);
    }
    if (origins.reads) {
        text = concat(text, count === 0 ? "@ImmOrigin" : ", @ImmOrigin");
    }
    if (origins.changes) {
        text = concat(text, count === 0 && !origins.reads ? "@MutOrigin" : ", @MutOrigin");
    }
    return concat(text, "]");
}

// Keep the same application through every container. A callback trait has no such parameters.
function signatureType(program: Program, names: SuppliedLinks, external: NativeOwner | null, type: TypeId): string {
    const known = nativeType(program, names, external, type);
    if (known !== "" || external === null || !actual(program, external, type)) {
        return known;
    }
    const count = nativeCount(program, type);
    return count === null ? argumentName(type) : decimal(count);
}

function nativeType(program: Program, names: SuppliedLinks, external: NativeOwner | null, type: TypeId): string {
    const kind = program.types.kind(type);
    const name = typeName(program, type);
    if (name !== null) {
        if (is<RuntimeName>(name)) {
            return kind.same(kindError) ? name.name : "";
        }
        return name.name;
    }
    const externalName = foreignClassName(program, type);
    if (externalName !== null) {
        const layout = program.classLayout(type);
        if (rawPointer(layout)) {
            const element = signatureType(program, names, external, program.types.argument(type, 0));
            return element === "" ? "" : around("Pointer", concat(element, ", MutUntrackedOrigin"));
        }
        const id = layout === null ? null : layout.form.external;
        return nativeClass(
            program,
            names,
            external,
            type,
            id === null ? externalName : structName(names, id, externalName),
        );
    }
    const arm = onlyArm(program, type);
    if (arm !== null) {
        return around("Optional", signatureType(program, names, external, arm));
    }
    if (
        !kind.same(kindList) &&
        !kind.same(kindSequence) &&
        !kind.same(kindTask) &&
        !kind.same(kindSlice) &&
        !kind.same(kindArray)
    ) {
        return "";
    }
    const inside = signatureType(program, names, external, program.types.argument(type, 0));
    if (kind.same(kindList)) {
        return around("List", inside);
    }
    if (kind.same(kindSequence)) {
        return around("NativeSequence", inside);
    }
    if (kind.same(kindTask)) {
        return around("Task", inside);
    }
    if (kind.same(kindSlice)) {
        return around("Span", inside);
    }
    const size = program.types.size(program.types.extent(type));
    return inside === "" || size === null ? "" : around("Array", concat(concat(inside, ", "), decimal(size)));
}

// Libraries §17. Reuse the same structural projection as a native file.
// Nominal types only match a handle of the installed defining module.
export function moduleValue(program: Program, type: TypeId): string {
    if (foreignClassName(program, type) !== null) {
        const layout = program.classLayout(type);
        return layout === null ? "" : (layout.form.external ?? "");
    }
    return signatureType(program, new SuppliedLinks(), null, type);
}

export function externalSites(program: Program): List<ExternalSite> {
    const names = new SuppliedLinks();
    let result = createList<ExternalSite>();
    for (let position: uint32 = 0; position < program.externals(); position += 1) {
        appendRow(result, new ExternalSite(program, names, program.external(new Id<ExternalKey>(position))));
    }
    return move(result);
}

export function externalTypes(program: Program): List<ExternalType> {
    const names = new SuppliedLinks();
    let result = createList<ExternalType>();
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const layout: borrow<ClassLayout | null> = program.classLayout(new Id<TypeRow>(position));
        if (layout === null) {
            continue;
        }
        const id = layout.form.external;
        if (id !== null) {
            appendRow(result, new ExternalType(program, names, id, layout));
        }
    }
    return move(result);
}
