import type { SelectedKernels } from "@program/targets/control/select";
import { exchangeRow, appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Host } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { Instance } from "@core/bodies/function";
import type { InstanceId, InstanceKey, ModuleConstantId, ModuleConstantKey } from "@core/storage/key";
import { type borrow, Error, move, type origins, type owned, type uint32 } from "@platform/core";
import type { Entry, ModuleConstant } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { Layout } from "../layout/layout.js";
import { homeOf } from "./kernels.js";
import { concat } from "../platform/format.js";
import { Callables } from "./callables.js";
import { ClosureNames } from "./closures.js";
import { Methods } from "./methods.js";
import { Constructors } from "./constructors.js";
import { FrameNames } from "./frames.js";
import type { FunctionLinks } from "./links.js";
import { OutputModules } from "./modules.js";
import { qualified } from "./qualification.js";
import { OutputStructs } from "./structs.js";
import { TakenNames } from "./taken.js";

// The name of each function and constant in its module. They are fixed before the first module is written, because a module
// imports the others by them. A library function keeps its name ahead of any private method.
export class OutputNames {
    readonly modules: OutputModules;
    readonly functions: FunctionLinks;
    readonly structs: origins<OutputStructs, order>;
    readonly constructors: Constructors;
    readonly methods: Methods;
    readonly closures: ClosureNames;
    readonly callables: Callables;
    frames: FrameNames;
    // By instance and by module constant. Null if the output does not have it.
    private instances: List<string | null>;
    private hosts: List<string>;
    private constants: List<string | null>;

    constructor(
        program: Program,
        order: OutputOrder,
        layout: Layout,
        functions: owned<FunctionLinks>,
        entries: List<Entry>,
    ) {
        this.instances = createList<string | null>();
        this.constants = createList<string | null>();
        let names = new TakenNames();
        // In every module of Mojo `main` is the start of a program, and it cannot raise an error of our type.
        for (let position: uint32 = 0; position < program.modules(); position += 1) {
            names.take(position, "main");
        }
        if (program.main === null) {
            for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
                const id = rowAt(entries, i).instance;
                const item = program.instance(id);
                names.take(item.module.position, publicName(program, item));
            }
        }
        const structs = new OutputStructs(program, order, layout, names);
        const constructors = new Constructors(program, order, layout);
        this.modules = new OutputModules(program, order, structs);
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const row: borrow<Instance> = program.instance(new Id<InstanceKey>(position));
            const own =
                order.selection.facts.index.body(position) && constructors.type(new Id<InstanceKey>(position)) === null;
            if (program.main === null && order.selection.facts.index.entry(new Id<InstanceKey>(position))) {
                appendRow<string | null>(this.instances, publicName(program, row));
            } else {
                appendRow<string | null>(this.instances, own ? names.free(row.module.position, row.name) : null);
            }
        }
        for (let position: uint32 = 0; position < program.constants(); position += 1) {
            const row = program.constant(new Id<ModuleConstantKey>(position));
            const wanted = constantName(program, row);
            appendRow<string | null>(
                this.constants,
                order.constants.at(position) === 0 ? null : names.free(row.module.position, wanted),
            );
        }
        this.closures = new ClosureNames(program, order, layout.bodies, names);
        this.callables = new Callables(program, order);
        this.frames = new FrameNames(program, order, layout, names);
        this.functions = move(functions);
        this.structs = move(structs);
        this.hosts = createList<string>();
        for (let i: uint32 = 0; i < rowCount(program.kernels.hosts); i += 1) {
            appendRow(this.hosts, "");
        }
        const selected: borrow<SelectedKernels> = order.selection.facts.kernels;
        for (let i: uint32 = 0; i < selected.hosts.count(); i += 1) {
            const index = selected.hosts.at(i).position;
            const number = selected.hostNumber(index);
            if (number < order.selection.facts.bodies.count) {
                continue;
            }
            const body = order.selection.body(number, new Host());
            const name = names.free(homeOf(program, body).position, "launch");
            exchangeRow(this.hosts, index, name);
        }
        this.methods = new Methods(program, layout, this.structs);
        this.constructors = move(constructors);
    }

    // Whether the program can call it. The hook of a type whose values are never made is none of these.
    reached(id: InstanceId): boolean {
        return rowAt(this.instances, id.position) !== null;
    }
    instance(id: InstanceId): string {
        return known(rowAt(this.instances, id.position));
    }
    host(index: uint32): string {
        return rowAt(this.hosts, index);
    }
    constant(id: ModuleConstantId): string {
        return known(rowAt(this.constants, id.position));
    }
}

function publicName(program: Program, row: Instance): string {
    return row.name === "main" ? qualified(program, row.module, row.name) : row.name;
}

// `Math.PI` is `Math_PI`.
function constantName(program: Program, row: ModuleConstant): string {
    const owner = row.owner;
    if (owner === null) {
        return row.name;
    }
    return concat(concat(program.name(owner), "_"), row.name);
}

function known(name: string | null): string {
    if (name === null) {
        throw new Error("A reference to something that was not found before");
    }
    return name;
}
