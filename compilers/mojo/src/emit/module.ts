import { bindStep } from "./releases/input.js";
import { PairIndex } from "@base/identity/pair-index";
import { writeChooser, bindOperations } from "./types/chooser.js";
import { attach } from "./frame/comments.js";
import { Host } from "@program/targets/control/bodies";
import type { Facts } from "@program/targets/selection/facts";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import { writeBody } from "./body.js";
import { TextConstant } from "@core/storage/constant";
import type { InstanceId, ModuleConstantId } from "@core/storage/key";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { ModuleId } from "@source/project";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { kindCallable, kindChar, kindSequence, kindUnion } from "@types/domains/domains";
import { homeKept } from "../layout/constant.js";
import type { Layout } from "../layout/layout.js";
import { dispatched } from "../layout/union.js";
import type { OutputModule } from "../selection/modules.js";
import { homeOf } from "../selection/kernels.js";
import { typesModule } from "../selection/structs.js";
import type { OutputNames } from "../selection/names.js";
import { intrinsicStaticString } from "../tree/intrinsic.js";
import { rowAt, rowCount } from "@platform/list";
import { AliasItem, ConstantItem, FunctionItem } from "../tree/item.js";
import { Deprecation } from "../tree/routine.js";
import { concat } from "../platform/format.js";
import { Tree } from "../tree/tree.js";
import { writeSubmissions } from "./adapters/kernel.js";
import { writeClosure } from "./types/arrow.js";
import { constantValue, writeAccessor } from "./values/constant.js";
import { writeDispatch } from "./types/dispatch.js";
import { Link, placeText } from "./frame/link.js";
import { writeFrames } from "./types/frames.js";
import { writeSequence } from "./types/sequence.js";
import { writeSteps } from "./releases/step.js";
import { writeContracts } from "./types/contracts.js";
import { writeStruct } from "./types/struct.js";
import { valueType } from "./types/typing.js";
import { writeScalarArm, writeUnion } from "./types/variant.js";

function writeFunction(link: mut<Link>, program: Program, layout: Layout, id: InstanceId): void {
    link.begin(program.instance(id).origin);
    const generic = link.names.families.routine(id);
    if (generic) {
        const owner = program.instance(id).application.owner;
        link.parameters(owner, id);
        bindStep(link, id);
        bindOperations(link, layout, id);
    }
    const number = layout.bodies.instance(id);
    const routine = writeBody(link, program, layout.selected, number, new Host());
    const name = link.instance(id);
    attach(link.tree.declarations, program.comments(siteOf(program, program.instance(id).origin)), name, name);
    let item = new FunctionItem(name, routine);
    const variables = link.variables;
    item.variables = link.signature(variables);
    link.item(item);
    if (generic) {
        link.parameters(null, null);
    }
}

function writeConstant(link: mut<Link>, program: Program, id: ModuleConstantId): void {
    const row = program.constant(id);
    link.begin(row.origin);
    const value = constantValue(link, program, row.value);
    const binding = link.constant(id);
    attach(link.tree.declarations, program.comments(siteOf(program, row.origin)), binding, binding);
    if (link.layout.bits.home(program, row.value).same(homeKept)) {
        return writeAccessor(link, binding, id, value);
    }
    const text = is<TextConstant>(program.value(row.value));
    const type = text ? link.plain(intrinsicStaticString) : valueType(link, row.type);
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
    for (let position: uint32 = 0; position < names.structs.count(); position += 1) {
        const row = names.structs.row(position);
        const own = row.module;
        const here = own === null ? module === null : module !== null && own.same(module);
        const kind = link.program.types.kind(row.type);
        if (!here) {
            continue;
        }
        link.begin(row.origin);
        if (kind.same(kindCallable)) {
            // Public names are roots even when the body makes only direct calls.
            if (own !== null) {
                writeDispatch(link, row.type);
            } else if (row.origin !== null || rowCount(row.aliases) !== 0 || layout.outside.gives(row.type)) {
                link.struct(row.type);
            }
        } else if (dispatched(kind)) {
            writeDispatch(link, row.type);
        } else if (kind.same(kindSequence)) {
            writeSequence(link, row.type);
        } else if (kind.same(kindUnion)) {
            writeUnion(link, row.type);
        } else if (kind.same(kindChar)) {
            writeScalarArm(link, row.type);
        } else {
            writeStruct(link, program, layout, row.type, names.families.contracts);
        }
        for (let i: uint32 = 0; i < rowCount(row.aliases); i += 1) {
            const alias = link.companion(row.type, rowAt(row.aliases, i));
            const target = link.struct(row.type);
            link.item(new AliasItem(alias, target));
        }
    }
    link.begin(null);
    if (module === null) {
        // Registering a signature can reach another descriptor. Link.struct interns every type once.
        for (let i: uint32 = 0; i < link.descriptors.count(); i += 1) {
            const type = link.descriptors.at(i);
            if (names.structs.at(type).module === null) {
                writeDispatch(link, type);
            }
        }
    }
}

function finished(link: owned<Link>): Tree {
    link.finish();
    const empty = new Tree();
    const tree = move(link.tree);
    link.tree = move(empty);
    return move(tree);
}

// The further host uses of a body, each with the kernels of its own call.
function writeHosts(link: mut<Link>, program: Program, layout: Layout, module: ModuleId): void {
    const facts: borrow<Facts> = layout.selected.facts;
    for (let i: uint32 = 0; i < facts.kernels.hosts.count(); i += 1) {
        const index = facts.kernels.hosts.at(i).position;
        const number = facts.kernels.hostNumber(index);
        if (number < facts.bodies.count) {
            continue;
        }
        const body = layout.selected.body(number, new Host());
        if (!homeOf(program, body).same(module)) {
            continue;
        }
        const routine = writeBody(link, program, layout.selected, number, new Host());
        const name = link.host(number);
        link.item(new FunctionItem(name, routine));
    }
}

// Writes one output module.
export function emitModule(
    program: Program,
    layout: Layout,
    names: OutputNames,
    file: uint32,
    descriptors: mut<Descriptors>,
): Tree | Refusal {
    const module: borrow<OutputModule> = names.modules.at(file);
    let link = new Link(program, layout, names, module.module, descriptors.test);
    for (let i: uint32 = 0; i < module.aliases.count(); i += 1) {
        const row = program.attributes.at(module.aliases.at(i).position);
        const location = placeText(program, siteOf(program, row.subject));
        const subject = concat(concat(row.label, " at "), location);
        link.item(new Deprecation(i, subject, program.attributes.text(row)));
    }
    writeStructs(link, program, layout, names, module.module);
    for (let position: uint32 = 0; position < module.constants.count(); position += 1) {
        writeConstant(link, program, module.constants.at(position));
    }
    let choosers = new PairIndex();
    for (let position: uint32 = 0; position < module.functions.count(); position += 1) {
        const id = module.functions.at(position);
        const first = names.families.template(id);
        if (names.families.asked(id) && choosers.insert(first.position, 0, 1) === null) {
            writeChooser(link, layout, first);
        }
        if (
            names.families.groups.routine(id).same(id) &&
            names.constructors.type(id) === null &&
            names.methods.name(id) === null
        ) {
            writeFunction(link, program, layout, id);
        }
    }
    link.begin(null);
    writeHosts(link, program, layout, module.module);
    for (let position: uint32 = 0; position < module.closures.count(); position += 1) {
        const id = module.closures.at(position);
        const index = layout.bodies.closure(id);
        const routine = layout.selected.facts.index.body(index)
            ? writeBody(link, program, layout.selected, index, new Host())
            : null;
        writeClosure(link, id, routine);
    }
    if (link.hole !== null) {
        const reason =
            "Mojo cannot follow a field that is moved out of a value which lives over a wait. Move the field before the first wait, or keep it in a variable of its own.";
        return new Refusal("MOJO_MOVE", reason, link.hole);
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
            names.structs.row(i).module === null &&
            program.types.kind(type).same(kindCallable) &&
            (descriptors.uses(type.position) || visible.at(type.position) !== 0)
        ) {
            link.struct(type);
        }
    }
    if (names.frames.stepped(program, layout)) {
        writeFrames(link);
    }
    if (layout.steps.any()) {
        writeSteps(link);
    }
    writeContracts(link, layout, names.families.contracts);
    writeStructs(link, program, layout, names, null);
    return finished(move(link));
}
