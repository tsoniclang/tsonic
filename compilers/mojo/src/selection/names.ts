import type { Contracts } from "../layout/contracts.js";

import { Families, FamilySelection } from "../layout/definitions.js";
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
import { Candidates, Methods } from "./methods.js";
import { Constructors, RecordUses } from "./constructors.js";
import { FrameNames } from "./frames.js";
import type { FunctionLinks } from "./links.js";
import { OutputModules } from "./modules.js";
import { OutputStructs, publicTypes } from "./structs.js";
import { Stems, TakenNames } from "./taken.js";

function traitNames(program: Program, families: Families, names: mut<TakenNames>, spelling: Spelling): List<string> {
    const contracts: borrow<Contracts> = families.contracts;
    let traits = createList<string>();
    for (let i: uint32 = 0; i < rowCount(contracts.traits); i += 1) {
        const contract = families.source.contract(rowAt(contracts.traits, i).contract);
        if (contract === null) {
            throw new Error("Missing selected constraint");
        }
        appendRow(traits, names.free(program.modules(), spelling.type(contract.name)));
    }
    return move(traits);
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
    readonly families: origins<Families, program | layout>;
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
    // By the first application of a routine: the function that chooses between its bodies.
    private choosers: PairIndex;
    private chooserNames: List<string>;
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
        const records = new RecordUses(program, order.selection);
        let constructors = new Constructors(program, order);
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            appendRow<string | null>(this.instances, null);
        }
        publicNames(program, order, names, this.instances);
        const visible = publicTypes(program, layout.contents, order.selection.facts.entries);
        const candidates = new Candidates(program, layout, order);
        let families = new Families(
            program,
            layout,
            new FamilySelection(order.types, visible, candidates.witnesses),
            functions.uniform(program, order.externals),
        );
        families.limit(program, layout, order.types);
        constructors.share(families, records);
        const structs = new OutputStructs(program, order, layout, names, families);
        this.visible = move(visible);
        const methods = new Methods(program, candidates, structs, records, families);
        this.traitNames = traitNames(program, families, names, spelling);
        this.records = move(records);
        this.modules = new OutputModules(program, order, structs);
        this.choosers = new PairIndex();
        this.chooserNames = createList<string>();
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const id = new Id<InstanceKey>(position);
            const first = families.template(id);
            if (!families.asked(id) || this.choosers.lookup(first.position, 0) !== null) {
                continue;
            }
            const row = program.instance(first);
            this.choosers.insert(first.position, 0, rowCount(this.chooserNames));
            appendRow(this.chooserNames, names.free(row.module.position, spelling.routine(row.name)));
        }
        let stems = new Stems();
        let pending = new IdList<InstanceKey>();
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const id = new Id<InstanceKey>(position);
            if (
                !order.selection.facts.index.body(position) ||
                !families.groups.routine(id).same(id) ||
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
        for (let position: uint32 = 0; position < program.instances(); position += 1) {
            const first = families.groups.routine(new Id<InstanceKey>(position));
            if (first.position !== position) {
                const name: string | null = rowAt(this.instances, first.position);
                exchangeRow<string | null>(this.instances, position, name);
            }
        }
        this.families = move(families);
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
        return rowAt(this.instances, id.position) !== null;
    }
    instance(id: InstanceId): string {
        return known(rowAt(this.instances, id.position));
    }
    chooser(first: InstanceId): string {
        const position = this.choosers.lookup(first.position, 0);
        return known(position === null ? null : rowAt(this.chooserNames, position));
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
