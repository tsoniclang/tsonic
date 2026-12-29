import { writeSubscriptions } from "./adapters/subscription.js";
import type { FailurePlan } from "@program/targets/selection/failure";
import type { Parameter } from "../tree/type.js";
import { IdList } from "@base/identity/list";
import { TextConstant } from "@core/storage/constant";
import type { InstanceId, ModuleConstantId } from "@core/storage/key";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { kindCallable, kindChar, kindSequence, kindUnion } from "@types/domains/domains";
import { homeKept } from "../layout/constant.js";
import type { Layout } from "../layout/layout.js";
import { dispatched } from "../layout/union.js";
import type { OutputModule } from "../selection/modules.js";
import { framesModule } from "../selection/frames.js";
import { typesModule } from "../selection/structs.js";
import type { OutputNames } from "../selection/names.js";
import { intrinsicStaticString } from "../tree/intrinsic.js";
import { rowAt, rowCount } from "@platform/list";
import { AliasItem, ConstantItem, FunctionItem } from "../tree/item.js";
import { Deprecation } from "../tree/routine.js";
import { concat } from "../platform/format.js";
import { faultFile } from "../runtime/files.js";
import { writeFault } from "./adapters/fault.js";
import { Tree } from "../tree/tree.js";
import { activation, frameOrigins } from "./types/activation.js";
import { writeSubmissions } from "./adapters/kernel.js";
import { writeClosure } from "./types/arrow.js";
import { constantValue, writeMaker } from "./values/constant.js";
import { CallbackTable } from "./types/callbacks.js";
import { writeDispatch } from "./types/dispatch.js";
import { writeFrames } from "./types/frames.js";
import { Link, placeText } from "./frame/link.js";
import { instanceBody } from "./routine.js";
import { writeSequence } from "./types/sequence.js";
import { writeStart } from "./types/driver.js";
import { writeSteps } from "./releases/step.js";
import { writeStruct } from "./types/struct.js";
import { valueType } from "./types/typing.js";
import { writeScalarArm, writeUnion } from "./types/variant.js";

function writeFunction(link: mut<Link>, program: Program, layout: Layout, id: InstanceId): void {
    const body = layout.bodies.instance(id);
    const waits = link.names.frames.has(body);
    for (let i: uint32 = 0; ; i += 1) {
        const index = link.names.elements.at(id, i);
        if (index === null) {
            break;
        }
        const name = link.elementFunction(id, index);
        const form = link.names.elements.form(index);
        const code = instanceBody(link, program, layout, id, form);
        link.item(new FunctionItem(name, code));
    }
    if (!link.names.elements.ordinary(id)) {
        return;
    }
    for (let i: uint32 = 0; ; i += 1) {
        const host = link.names.variants.at(body, i);
        if (host === null && i !== 0) {
            break;
        }
        link.gpu.host = host;
        const name = host === null ? link.instance(id) : link.host(host);
        const code = waits
            ? activation(link, program, layout, body)
            : instanceBody(link, program, layout, id, new IdList<Parameter>());
        const driver = link.names.driver;
        if (driver === null || !driver.waiting || !id.same(driver.main)) {
            link.item(new FunctionItem(name, code));
        }
        if (driver !== null && driver.synchronous && id.same(driver.main)) {
            writeStart(link, driver);
        }
        if (host === null) {
            break;
        }
    }
    link.gpu.host = null;
}

function writeConstant(link: mut<Link>, program: Program, id: ModuleConstantId): void {
    const row = program.constant(id);
    const value = constantValue(link, program, row.value);
    if (link.layout.bits.home(program, row.value).same(homeKept)) {
        const maker = link.constant(id);
        return writeMaker(link, maker, row.type, value);
    }
    const text = is<TextConstant>(program.value(row.value));
    const type = text ? link.plain(intrinsicStaticString) : valueType(link, row.type);
    const binding = link.constant(id);
    link.item(new ConstantItem(binding, type, value));
}

// Share the actual descriptor references across modules, independently of the source type inventory.
export class Descriptors {
    readonly test: boolean;
    private needed: Uint32Vector;

    constructor(test: boolean, count: uint32) {
        this.test = test;
        this.needed = zeros(count);
    }

    collect(this: mut<Descriptors>, link: Link): void {
        for (let i: uint32 = 0; i < link.descriptors.count(); i += 1) {
            this.needed.replace(link.descriptors.at(i).position, 1);
        }
    }

    uses(position: uint32): boolean {
        return this.needed.at(position) !== 0;
    }
}

// The structs of one module, or of the module with the records and unions.
function writeStructs(
    link: mut<Link>,
    program: Program,
    layout: Layout,
    names: OutputNames,
    module: ModuleId | null,
): void {
    let callbacks = new CallbackTable();
    for (let position: uint32 = 0; position < names.structs.count(); position += 1) {
        const row = names.structs.row(position);
        const own = row.module;
        const here = own === null ? module === null : module !== null && own.same(module);
        const kind = link.program.types.kind(row.type);
        if (!here) {
            continue;
        }
        if (kind.same(kindCallable)) {
            // Public names are roots even when the body makes only direct calls.
            if (row.origin !== null || rowCount(row.aliases) !== 0 || layout.outside.gives(row.type)) {
                link.struct(row.type);
            }
        } else if (dispatched(kind)) {
            writeDispatch(link, row.type, callbacks);
        } else if (kind.same(kindSequence)) {
            writeSequence(link, row.type);
        } else if (kind.same(kindUnion)) {
            writeUnion(link, row.type);
        } else if (kind.same(kindChar)) {
            writeScalarArm(link, row.type);
        } else {
            writeStruct(link, program, layout, row.type);
        }
        for (let i: uint32 = 0; i < rowCount(row.aliases); i += 1) {
            const alias = link.common(rowAt(row.aliases, i));
            const target = link.struct(row.type);
            link.item(new AliasItem(alias, target));
        }
    }
    if (module === null) {
        // Registering a signature can reach another descriptor. Link.struct interns every type once.
        for (let i: uint32 = 0; i < link.descriptors.count(); i += 1) {
            const type = link.descriptors.at(i);
            writeDispatch(link, type, callbacks);
        }
    }
    callbacks.write(link);
}

function finished(link: owned<Link>): Tree {
    link.finish();
    const empty = new Tree();
    const tree = move(link.tree);
    link.tree = move(empty);
    return move(tree);
}

export function emitFault(program: Program, layout: Layout, names: OutputNames, report: FailurePlan): Tree {
    let link = new Link(program, layout, names, faultFile, false);
    writeFault(link, report);
    return finished(move(link));
}

export function prepareFrames(program: Program, layout: Layout, names: mut<OutputNames>, test: boolean): void {
    if (names.frames.count() === 0) {
        return;
    }
    let link = new Link(program, layout, names, framesModule, test);
    const origins = frameOrigins(link, program, layout);
    names.frames.origins = move(origins);
}

// Writes one output module.
export function emitModule(
    program: Program,
    layout: Layout,
    names: OutputNames,
    file: uint32,
    descriptors: mut<Descriptors>,
): Tree {
    const module: borrow<OutputModule> = names.modules.at(file);
    let link = new Link(program, layout, names, module.module, descriptors.test);
    for (let i: uint32 = 0; i < module.aliases.count(); i += 1) {
        const row = program.attributes.at(module.aliases.at(i).position);
        const location = placeText(program, row.subject);
        const subject = concat(concat(row.label, " at "), location);
        link.item(new Deprecation(i, subject, program.attributes.text(row)));
    }
    writeStructs(link, program, layout, names, module.module);
    for (let position: uint32 = 0; position < module.constants.count(); position += 1) {
        writeConstant(link, program, module.constants.at(position));
    }
    for (let position: uint32 = 0; position < module.functions.count(); position += 1) {
        const id = module.functions.at(position);
        if (names.constructors.type(id) === null && names.methods.name(id) === null) {
            writeFunction(link, program, layout, id);
        }
    }
    for (let position: uint32 = 0; position < module.closures.count(); position += 1) {
        writeClosure(link, program, layout, module.closures.at(position));
    }
    writeSubmissions(link, program, layout);
    descriptors.collect(link);
    return finished(move(link));
}

// Writes the module with what belongs to no module of the program: the structs of records and unions, and the releases by steps.
export function emitTypes(
    program: Program,
    layout: Layout,
    names: OutputNames,
    descriptors: Descriptors,
    visible: Uint32Vector,
): Tree {
    let link = new Link(program, layout, names, typesModule, descriptors.test);
    for (let i: uint32 = 0; i < names.structs.count(); i += 1) {
        const type = names.structs.row(i).type;
        if (
            program.types.kind(type).same(kindCallable) &&
            (descriptors.uses(type.position) || visible.at(type.position) !== 0)
        ) {
            link.struct(type);
        }
    }
    writeSubscriptions(link);
    if (layout.steps.any()) {
        writeSteps(link);
    }
    writeStructs(link, program, layout, names, null);
    return finished(move(link));
}

// Writes the module with a branch for each frame of the program.
export function emitFrames(program: Program, layout: Layout, names: OutputNames, descriptors: mut<Descriptors>): Tree {
    let link = new Link(program, layout, names, framesModule, descriptors.test);
    writeFrames(link);
    descriptors.collect(link);
    return finished(move(link));
}
