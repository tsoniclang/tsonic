import type { Facts } from "@program/targets/selection/facts";
import type { SelectedKernels } from "@program/targets/control/select";
import { ConstructorBody, Host } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey, ModuleConstantId, ModuleConstantKey } from "@core/storage/key";
import { appendRow, createList, editRow, type List, replaceRow, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { JavaScriptRequest } from "./request.js";
import type { ModuleId } from "@source/project";
import {
    type borrow,
    Error,
    is,
    type ImplicitlyCopyable,
    move,
    type mut,
    type owned,
    type uint32,
} from "@platform/core";
import { numberedName } from "@base/text/digits";
import { concat } from "../platform/format.js";
import { callable, ExportedNames } from "./exports.js";
import type { FunctionLinks } from "./library.js";
import type { Layout } from "../layout/layout.js";
import type { OutputModules } from "./modules.js";

// What an import statement needs.
export class ImportLink implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly name: string;

    constructor(specifier: string, name: string) {
        this.specifier = specifier;
        this.name = name;
    }
}

// Something that a module exports. A function of another module is exported again.
export class ExportLink implements ImplicitlyCopyable {
    readonly target: InstanceId | ModuleConstantId;
    readonly name: string;

    constructor(target: InstanceId | ModuleConstantId, name: string) {
        this.target = target;
        this.name = name;
    }
}

// The module that defines something, and the name under which other modules import it.
class Home implements ImplicitlyCopyable {
    readonly module: ModuleId;
    readonly name: string | null;
    readonly publicEntry: boolean;

    readonly local: string;
    readonly constructs: boolean;
    constructor(module: ModuleId, name: string | null, publicEntry: boolean, local: string, constructs: boolean) {
        this.constructs = constructs;
        this.local = local;
        this.publicEntry = publicEntry;
        this.module = module;
        this.name = name;
    }
}

function instanceAt(position: uint32): InstanceId {
    return new Id<InstanceKey>(position);
}
// A constant of a class has the name of the class in front: `Math_PI`.
export function constantName(program: Program, id: ModuleConstantId): string {
    const row = program.constant(id);
    const owner = row.owner;
    return owner === null ? row.name : concat(concat(program.name(owner), "_"), row.name);
}

function constantAt(position: uint32): ModuleConstantId {
    return new Id<ModuleConstantKey>(position);
}

// How the output modules refer to each other. All names are fixed before the first module is written.
export class Links {
    readonly modules: OutputModules;
    readonly functions: FunctionLinks;
    private instances: List<Home>;
    private constants: List<Home>;
    private variants: List<Home>;
    private offset: uint32;
    // By output module.
    private exported: List<List<ExportLink>>;
    private names: ExportedNames;

    constructor(
        program: Program,
        request: JavaScriptRequest,
        layout: Layout,
        modules: owned<OutputModules>,
        functions: owned<FunctionLinks>,
    ) {
        this.modules = move(modules);
        this.functions = move(functions);
        this.instances = createList<Home>();
        this.constants = createList<Home>();
        this.variants = createList<Home>();
        this.offset = request.selection.facts.bodies.count;
        this.exported = createList<List<ExportLink>>();
        this.names = new ExportedNames();
        const files = this.modules.count();
        for (let file: uint32 = 0; file < files; file += 1) {
            appendRow(this.exported, createList<ExportLink>());
        }
        // Count only definitions in the same native scope. Methods have their own prototypes.
        const facts: borrow<Facts> = request.selection.facts;
        let seen = new ExportedNames();
        let repeated = new ExportedNames();
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const row = program.instance(instanceAt(position));
            let local = row.name;
            let constructs = false;
            if (facts.index.body(position) && !layout.classes.method(position)) {
                const body = request.selection.body(position, new Host());
                if (is<ConstructorBody>(body.form)) {
                    constructs = true;
                    local = facts.names.plainType(body.signature.result.type);
                }
                if (!seen.take(row.module, local)) {
                    repeated.take(row.module, local);
                }
            }
            appendRow(this.instances, new Home(row.module, null, false, local, constructs));
        }
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const home = rowAt(this.instances, position);
            if (
                !facts.index.body(position) ||
                layout.classes.method(position) ||
                !repeated.has(home.module, home.local)
            ) {
                continue;
            }
            const body = request.selection.body(position, new Host());
            const local = is<ConstructorBody>(body.form)
                ? facts.names.type(body.signature.result.type)
                : facts.names.instance(instanceAt(position));
            const module = home.module;
            const constructs = home.constructs;
            replaceRow(this.instances, position, new Home(module, null, false, local, constructs));
        }
        for (let position: uint32 = 0; position < program.constants(); position += 1) {
            const constant = program.constant(constantAt(position));
            appendRow(this.constants, new Home(constant.module, null, false, constant.name, false));
        }
        const publications: borrow<List<Entry>> = facts.entries;
        for (let position: uint32 = 0; position < rowCount(publications); position += 1) {
            this.publish(rowAt(publications, position));
        }
        this.linkInstances(program, request, layout);
        const kernels: borrow<SelectedKernels> = request.selection.facts.kernels;
        for (let i: uint32 = 0; i < kernels.hosts.count(); i += 1) {
            const number = kernels.hostNumber(kernels.hosts.at(i).position);
            if (number < this.offset) {
                continue;
            }
            const id = request.selection.body(number, new Host()).id;
            if (!is<Id<InstanceKey>>(id) || number !== this.offset + rowCount(this.variants)) {
                throw new Error("Missing selected host definition");
            }
            const row = program.instance(id);
            const name = this.free(row.module, row.name);
            appendRow(this.variants, new Home(row.module, name, false, row.name, false));
        }
        this.linkConstants(program, request);
    }

    // The names for the caller come first. Other modules use them too.
    private publish(this: mut<Links>, row: Entry): void {
        this.names.take(row.root, row.name);
        this.add(row.root, new ExportLink(row.instance, row.name));
        const home = rowAt(this.instances, row.instance.position);
        const module = home.module;
        const name = home.name === null && module.same(row.root) ? row.name : home.name;
        const local = home.local;
        const constructs = home.constructs;
        replaceRow(this.instances, row.instance.position, new Home(module, name, true, local, constructs));
    }

    private linkInstances(this: mut<Links>, program: Program, request: JavaScriptRequest, layout: Layout): void {
        const driver = request.selection.facts.driver;
        const start = driver.start;
        const install = driver.install;
        const frame = driver.frame;
        const report = driver.report;
        for (let position: uint32 = 0; position < request.linkedInstances.count(); position += 1) {
            const home = rowAt(this.instances, position);
            const launched = program.main !== null && start !== null && start.position === position;
            const selected =
                launched ||
                (install !== null && install.position === position) ||
                (frame !== null && frame.position === position) ||
                (report !== null && report.position === position);
            if (
                layout.classes.method(position) ||
                (!selected && request.linkedInstances.at(position) === 0) ||
                home.name !== null
            ) {
                continue;
            }
            const module = home.module;
            const published = home.publicEntry;
            const local = home.local;
            const constructs = home.constructs;
            const id = instanceAt(position);
            const name = this.free(module, local);
            this.add(module, new ExportLink(id, name));
            replaceRow(this.instances, position, new Home(module, name, published, local, constructs));
        }
    }

    private linkConstants(this: mut<Links>, program: Program, request: JavaScriptRequest): void {
        for (let position: uint32 = 0; position < request.linkedConstants.count(); position += 1) {
            if (request.linkedConstants.at(position) === 0) {
                continue;
            }
            const id = constantAt(position);
            const module = rowAt(this.constants, position).module;
            const name = this.free(module, constantName(program, id));
            this.add(module, new ExportLink(id, name));
            replaceRow(this.constants, position, new Home(module, name, false, name, false));
        }
    }

    private add(this: mut<Links>, module: ModuleId, row: ExportLink): void {
        const file = this.modules.position(module);
        appendRow(editRow(this.exported, file), row);
    }

    // The wanted name, with a number if the module exports something else under it.
    private free(this: mut<Links>, module: ModuleId, wanted: string): string {
        if (!callable(wanted) && this.names.take(module, wanted)) {
            return wanted;
        }
        let number: uint32 = 2;
        let name = numberedName(wanted, number);
        while (!this.names.take(module, name)) {
            number += 1;
            name = numberedName(wanted, number);
        }
        return name;
    }

    // Null if the function is defined in the module itself.
    launcher(id: InstanceId): ImportLink {
        const home = rowAt(this.instances, id.position);
        const name = home.name;
        if (name === null) {
            throw new Error("Missing link to driver start");
        }
        return new ImportLink(this.modules.path(home.module), name);
    }

    localName(program: Program, from: ModuleId, id: InstanceId): string {
        const home = rowAt(this.instances, id.position);
        if (home.module.same(from)) {
            return home.local;
        }
        const instance = program.instance(id);
        return (
            (home.constructs
                ? program.importName(from, instance.signature.result)
                : program.importName(from, instance.origin)) ?? home.local
        );
    }

    published(id: InstanceId): boolean {
        return rowAt(this.instances, id.position).publicEntry;
    }

    host(from: ModuleId, number: uint32): ImportLink | null {
        return number < this.offset
            ? this.find(from, rowAt(this.instances, number))
            : this.find(from, rowAt(this.variants, number - this.offset));
    }

    variant(number: uint32): string {
        const name = rowAt(this.variants, number - this.offset).name;
        if (name === null) {
            throw new Error("Missing host export");
        }
        return name;
    }

    // Null if the constant is defined in the module itself.
    constant(from: ModuleId, id: ModuleConstantId): ImportLink | null {
        return this.find(from, rowAt(this.constants, id.position));
    }

    private find(from: ModuleId, home: Home): ImportLink | null {
        if (home.module.same(from)) {
            return null;
        }
        const name = home.name;
        if (name === null) {
            throw new Error("A reference to another module that was not found before");
        }
        return new ImportLink(
            this.modules.at(this.modules.position(from)).relative(this.modules.path(home.module)),
            name,
        );
    }

    // What an output module exports: the names for the caller, then those for other modules.
    exports(file: uint32): borrow<List<ExportLink>, this> {
        return rowAt(this.exported, file);
    }
}
