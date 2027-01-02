import type { Routines } from "../layout/generic/routines.js";
import { kindInterface, labelOf } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { TypeNames } from "@program/types/public-names";
import { Refusal, siteOf } from "@program/targets/refusal";
import { TextIndex } from "@base/text/text-index";
import { PairIndex } from "@base/identity/pair-index";
import type { Spelling } from "./spelling.js";
import type { SelectedKernels } from "@program/targets/publication/select";
import { exchangeRow, appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Host } from "@program/targets/control/bodies";
import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import type { Instance } from "@core/bodies/function";
import type { InstanceId, InstanceKey, ModuleConstantId, ModuleConstantKey } from "@core/storage/key";
import { type borrow, Error, move, type mut, type origins, type owned, type uint32 } from "@platform/core";
import type { Entry, ModuleConstant } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { Layout } from "../layout/layout.js";
import { homeOf } from "./kernels.js";
import { concat } from "../platform/format.js";
import { Callables } from "./callables.js";
import { ClosureNames } from "./closures.js";
import { Methods } from "./methods.js";
import { Constructors, RecordUses } from "./constructors.js";
import { FrameNames } from "./frames.js";
import type { FunctionLinks } from "./links.js";
import { OutputModules } from "./modules.js";
import { OutputStructs, publicTypes } from "./structs.js";
import { Stems, TakenNames } from "./taken.js";

// The names of what stands beside the program in the module of the shared types.
class CommonNames {
    // By trait, by member that all types answer and by type that an alias chooses.
    readonly traits: List<string>;
    readonly members: List<string>;
    readonly terms: List<string>;

    constructor(program: Program, layout: Layout, names: mut<TakenNames>, spelling: Spelling) {
        const common = program.modules();
        this.traits = createList<string>();
        this.members = createList<string>();
        this.terms = createList<string>();
        for (let i: uint32 = 0; i < layout.contracts.count(); i += 1) {
            const name = program.name(layout.contracts.at(i).contract);
            appendRow(this.traits, names.free(common, spelling.type(name)));
        }
        for (let i: uint32 = 0; i < layout.members.count(); i += 1) {
            const word = layout.members.at(i).word;
            appendRow(this.members, names.free(common, spelling.routine(word)));
        }
        for (let i: uint32 = 0; i < layout.terms.count(); i += 1) {
            const word = termWord(program, layout.terms.at(i).type);
            appendRow(this.terms, names.free(common, spelling.type(word)));
        }
    }
}

// ItemToResult, or the name of the interface.
function termWord(program: Program, type: TypeId): string {
    const kind = program.types.kind(type);
    return kind.same(kindInterface) ? concat("Any_", program.name(program.types.nominalOwner(type))) : labelOf(kind);
}

// The name of each function and constant in its module. They are fixed before the first module is written, because a module
// imports the others by them. A library function keeps its name ahead of any private method.
function publicNames(
    program: Program,
    order: OutputOrder,
    names: mut<TakenNames>,
    instances: mut<List<string | null>>,
): void {
    const spelling = order.spelling;
    if (program.main === null) {
        let publicStems = new Stems();
        let exported = new IdList<InstanceKey>();
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const id = new Id<InstanceKey>(position);
            if (order.selection.facts.index.entry(id)) {
                const item = program.instance(id);
                publicStems.request(
                    item.module.position,
                    spelling.routine(item.name),
                    spelling.value(order.selection.facts.names.instance(id)),
                    item.name,
                );
                exported.append(id);
            }
        }
        for (let i: uint32 = 0; i < exported.count(); i += 1) {
            const id = exported.at(i);
            const item = program.instance(id);
            const name = publicStems.choose(
                names,
                item.module.position,
                spelling.routine(item.name),
                spelling.value(order.selection.facts.names.instance(id)),
                item.name,
            );
            exchangeRow<string | null>(instances, id.position, name);
        }
    }
}

export class OutputNames {
    readonly traitNames: List<string>;
    readonly memberNames: List<string>;
    readonly terms: List<string>;
    readonly visible: Uint32Vector;
    readonly spelling: Spelling;
    readonly modules: OutputModules;
    readonly functions: FunctionLinks;
    readonly structs: origins<OutputStructs, order>;
    readonly records: RecordUses;
    readonly constructors: Constructors;
    readonly methods: Methods;
    readonly closures: ClosureNames;
    readonly callables: Callables;
    frames: FrameNames;
    // By instance and by module constant. Null if the output does not have it.
    private instances: List<string | null>;
    private hosts: List<string>;
    private readonly routines: borrow<Routines, layout>;
    private constants: List<string | null>;

    constructor(program: Program, order: OutputOrder, layout: Layout, functions: owned<FunctionLinks>) {
        this.spelling = order.spelling;
        const spelling = order.spelling;
        this.instances = createList<string | null>();
        this.constants = createList<string | null>();
        let names = new TakenNames();
        // In every module of Mojo `main` is the start of a program, and it cannot raise an error of our type.
        for (let position: uint32 = 0; position < program.modules(); position += 1) {
            names.take(position, "main");
        }
        const records = new RecordUses(program, layout);
        const constructors = new Constructors(program, layout, records);
        this.routines = layout.routines;
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            appendRow<string | null>(this.instances, null);
        }
        publicNames(program, order, names, this.instances);
        const visible = publicTypes(program, layout.contents, order.selection.facts.entries);
        const structs = new OutputStructs(program, order, layout, names);
        this.visible = move(visible);
        const methods = new Methods(program, layout, structs, records);
        const common = new CommonNames(program, layout, names, spelling);
        this.traitNames = move(common.traits);
        this.memberNames = move(common.members);
        this.terms = move(common.terms);
        this.records = move(records);
        this.modules = new OutputModules(program, order, structs);
        let stems = new Stems();
        let pending = new IdList<InstanceKey>();
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const id = new Id<InstanceKey>(position);
            if (
                !order.selection.facts.index.body(position) ||
                layout.routines.first(position) !== position ||
                constructors.type(id) !== null ||
                rowAt(this.instances, position) !== null
            ) {
                continue;
            }
            const method = methods.name(id);
            if (method !== null) {
                exchangeRow<string | null>(this.instances, position, method);
                continue;
            }
            const row: borrow<Instance> = program.instance(id);
            stems.request(
                row.module.position,
                spelling.routine(row.name),
                spelling.value(order.selection.facts.names.instance(id)),
                row.name,
            );
            pending.append(id);
        }
        for (let i: uint32 = 0; i < pending.count(); i += 1) {
            const id = pending.at(i);
            const row = program.instance(id);
            const name = stems.choose(
                names,
                row.module.position,
                spelling.routine(row.name),
                spelling.value(order.selection.facts.names.instance(id)),
                row.name,
            );
            exchangeRow<string | null>(this.instances, id.position, name);
        }
        for (let position: uint32 = 0; position < program.constants(); position += 1) {
            const row = program.constant(new Id<ModuleConstantKey>(position));
            const wanted = spelling.value(constantName(program, row));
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
        this.hosts = hostNames(program, order, names);
        this.methods = move(methods);
        this.constructors = move(constructors);
    }

    // Whether the program can call it. The hook of a type whose values are never made is none of these.
    reached(id: InstanceId): boolean {
        return rowAt(this.instances, this.routines.first(id.position)) !== null;
    }
    instance(id: InstanceId): string {
        return known(rowAt(this.instances, this.routines.first(id.position)));
    }
    host(index: uint32): string {
        return rowAt(this.hosts, index);
    }
    constant(id: ModuleConstantId): string {
        return known(rowAt(this.constants, id.position));
    }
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

// Distinguish a new style collision from an overload or an alternate export.
class PublicNames {
    private words: TextIndex;
    private first: PairIndex;
    constructor() {
        this.words = new TextIndex(0xffff_fff0);
        this.first = new PairIndex();
    }

    private word(this: mut<PublicNames>, text: string): uint32 {
        const index = this.words.intern(text);
        if (index === null) {
            throw new Error("Too many public names");
        }
        return index;
    }

    conflict(this: mut<PublicNames>, group: uint32, source: string, styled: string): string | null {
        const current = this.word(source);
        const key = this.word(styled);
        const known = this.first.insert(group, key, current);
        if (known === null || known === current) {
            return null;
        }
        const pair = concat(concat(this.words.key(known), " and "), source);
        return concat(concat("Public Mojo names ", pair), concat(" both become ", styled));
    }
}

export function checkPublic(program: Program, order: OutputOrder): Refusal | null {
    if (!order.spelling.enabled) {
        return null;
    }
    let visible = new PublicNames();
    const entries: borrow<List<Entry>> = order.selection.facts.entries;
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const instance = program.instance(rowAt(entries, i).instance);
        const message = visible.conflict(instance.module.position, instance.name, order.spelling.value(instance.name));
        if (message !== null) {
            return new Refusal("MOJO_EXPORT", message, siteOf(program, instance.origin));
        }
    }
    const codes: borrow<TypeNames> = order.selection.facts.names;
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        if (!codes.selected(alias.root) || order.types.at(alias.type.position) === 0) {
            continue;
        }
        const module = codes.home(alias.type);
        const group = module === null ? program.modules() : module.position;
        const message = visible.conflict(group, alias.name, order.spelling.type(alias.name));
        if (message !== null) {
            return new Refusal("MOJO_EXPORT", message, siteOf(program, alias.origin));
        }
    }
    return null;
}

function hostNames(program: Program, order: OutputOrder, names: mut<TakenNames>): List<string> {
    let hosts = createList<string>();
    for (let i: uint32 = 0; i < rowCount(program.kernels.hosts); i += 1) {
        appendRow(hosts, "");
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
        exchangeRow(hosts, index, name);
    }
    return move(hosts);
}
