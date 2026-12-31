import { numberedName } from "@base/text/digits";
import { Declare, ForEach, Try } from "../tree/statement.js";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { ModuleKey } from "@source/project";
import type { TypeNames } from "@program/types/public-names";
import { className } from "../layout/platform.js";
import { reserveRuntime } from "../tree/names.js";
import { ExecutorInputs } from "./runtime/executor.js";
import { type Struct, distinct } from "../tree/item.js";
import type { Type } from "../tree/type.js";
import type { Tree, RootCalls } from "../tree/tree.js";
import type { Routine } from "../tree/routine.js";

// Slot numbers restart at zero in every routine. Share their spellings
// across this output without keeping any names alive between projects.
export class Symbols {
    executor: ExecutorInputs;
    readonly root: RootCalls | null;
    readonly runtime: boolean;
    // From the folder of a generated file to the folder of the project. Empty without sources on disk.
    sourceRoot: string;
    readonly hidden: Set<string>;
    scope: Set<string>;
    nullable: Set<uint32>;
    readonly cellFields: Map<string, Set<uint32>>;
    readonly products: Map<uint32, string>;
    readonly fields: Map<string, string[]>;
    readonly constructors: Map<uint32, string>;
    readonly members: Set<uint32>;
    readonly storedReceivers: Set<uint32>;
    readonly environmentEnds: Set<uint32>;
    readonly methods: Map<uint32, string>;
    readonly files: Map<uint32, string>;
    readonly owners: Map<uint32, string>;
    readonly homes: Map<uint32, uint32>;
    readonly containers: Map<uint32, string>;
    rows: Map<uint32, uint32>;
    backing: string[];
    patternLocal: string;
    cleanupFailure: string;
    taskFailure: string;
    received: string;
    lists: Map<uint32, string>;
    policies: Map<uint32, string>;
    slots: string[];
    defaults: string[];
    constants: Map<uint32, string>;
    private offsets: Map<uint32, uint32>;

    constructor(tree: Tree, types: Struct[], runtime: boolean, naming: TypeNames) {
        let homes = new Map<uint32, uint32>();
        let modules = new Set<uint32>();
        let reserved = new Set<string>();
        reserveRuntime(reserved);
        reserved.insert("_");
        for (const name of "Start CompilerServices ExportCalls ProcessCells RawLayouts RawStorage RawAddress NativeSymbols".split(
            " ",
        )) {
            reserved.insert(name);
        }
        for (const item of types) {
            reserved.insert(item.type.keyword);
            const home = naming.home(new Id<TypeRow>(item.id));
            if (home !== null) {
                homes.set(item.id, home.position);
                modules.insert(home.position);
            }
        }
        for (const row of tree.methods) {
            if (!row.lexical) {
                modules.insert(row.sourceModule);
            }
        }
        let files = new Map<uint32, string>();
        let stems = new Map<uint32, string>();
        let seen = new Set<string>();
        let common = new Set<string>();
        let methodsByFile = new Set<string>();
        for (const row of tree.methods) {
            if (!row.lexical && (row.receiver === null || row.explicitReceiver)) {
                methodsByFile.insert(`${row.sourceModule}/${row.authored}`);
            }
        }
        let owners = new Map<uint32, string>();
        let paths = new Set<string>();
        let scopes = new Map<uint32, Set<string>>();
        for (const id of modules) {
            const path = distinct(safePath(naming.path(new Id<ModuleKey>(id))), paths);
            const parts = path.split("/");
            const stem = className(parts[parts.len() - 1]);
            files.set(id, path);
            stems.set(id, stem);
            if (!seen.insert(stem)) {
                common.insert(stem);
            }
        }
        for (const id of modules) {
            const stem = stems[id];
            const conflict = methodsByFile.contains(`${id}/${stem}`);
            const first: uint32 = conflict || reserved.contains(stem) ? 2 : common.contains(stem) ? 1 : 0;
            const owner = available(stem, first, reserved);
            owners.set(id, owner);
            let scope = new Set<string>();
            scope.insert(owner);
            scopes.set(id, move(scope));
        }
        this.homes = move(homes);
        this.files = move(files);
        this.owners = move(owners);
        this.executor = new ExecutorInputs(tree);
        this.root = tree.root;
        this.runtime = runtime;
        this.sourceRoot = "";
        this.hidden = conflicts(tree, types);
        this.scope = new Set<string>();
        this.nullable = new Set<uint32>();
        let cellFields = new Map<string, Set<uint32>>();
        let products = new Map<uint32, string>();
        let fields = new Map<string, string[]>();
        for (const type of types) {
            let backed = new Set<uint32>();
            for (let i: uint32 = 0; i < type.fields.len(); i += 1) {
                if (type.fields[i].cell && !type.fields[i].address) {
                    backed.insert(i);
                }
            }
            if (backed.len() !== 0) {
                cellFields.set(type.type.keyword, move(backed));
            }
            products.set(type.id, type.type.keyword);
            let members: string[] = [];
            for (const name of type.names) {
                members.push(name);
            }
            fields.set(type.type.keyword, move(members));
        }
        this.cellFields = move(cellFields);
        this.products = move(products);
        this.fields = move(fields);
        let constructors = new Map<uint32, string>();
        let members = new Set<uint32>();
        let storedReceivers = new Set<uint32>();
        let names = new Map<uint32, string>();
        let containers = new Map<uint32, string>();
        let scopedNames = new Set<string>();
        let repeated = new Set<string>();
        for (const row of tree.methods) {
            if (!row.lexical && (row.receiver === null || row.explicitReceiver)) {
                const owner = this.owners.get(row.sourceModule);
                if (owner === null) {
                    throw new Error("Missing C# module");
                }
                containers.set(row.method, owner);
                const key = owner + "." + row.authored;
                if (!scopedNames.insert(key)) {
                    repeated.insert(key);
                }
            }
        }
        for (const row of tree.methods) {
            const formal = row.receiver;
            if (formal !== null && row.variables[formal].type.address) {
                storedReceivers.insert(row.method);
            }
            if (row.lexical) {
                names.set(row.method, row.authored);
                continue;
            }
            if (row.authored.isEmpty()) {
                continue;
            }
            const receiver = row.receiver;
            if (receiver !== null && !row.explicitReceiver) {
                const owner = row.variables[receiver].type.keyword;
                if (row.constructs) {
                    constructors.set(row.method, owner);
                } else {
                    members.insert(row.method);
                }
                names.set(row.method, row.authored);
            } else {
                const owner = containers.get(row.method);
                if (owner === null) {
                    throw new Error("Missing C# declaration scope");
                }
                const extended = repeated.contains(owner + "." + row.authored) && !row.application.isEmpty();
                names.set(row.method, distinct(extended ? row.application : row.authored, scopes[row.sourceModule]));
            }
        }
        for (const row of tree.methods) {
            if (!row.authored.isEmpty()) {
                continue;
            }
            names.set(row.method, distinct("closure", scopes[row.sourceModule]));
        }
        this.containers = move(containers);
        this.methods = move(names);
        this.members = move(members);
        this.storedReceivers = move(storedReceivers);
        let ends = new Set<uint32>();
        for (const row of tree.environments) {
            ends.insert(row.method);
        }
        this.environmentEnds = move(ends);
        this.constructors = move(constructors);
        this.patternLocal = "arm";
        this.cleanupFailure = "failure";
        this.taskFailure = "error";
        this.received = "received";
        this.lists = new Map<uint32, string>();
        this.policies = new Map<uint32, string>();
        this.offsets = new Map<uint32, uint32>();
        this.slots = ["value"];
        this.rows = new Map<uint32, uint32>();
        this.backing = [""];
        this.defaults = ["value = default!"];
        this.constants = new Map<uint32, string>();
        for (const item of tree.constants) {
            this.constants.set(item.id, `CompilerServices.C${item.id}.Storage`);
        }
        this.positions(tree);
    }

    private positions(this: mut<Symbols>, tree: Tree): void {
        let next: uint32 = 0;
        let index: uint32 = 0;
        for (const row of tree.methods) {
            this.rows.set(row.method, index);
            index += 1;
            if (row.expressionSites.len() !== 0) {
                this.offsets.set(row.method, next);
            }
            next += row.expressionSites.len();
            while (this.slots.len() < row.variables.len()) {
                const name = "";
                this.slots.push(name);
                this.backing.push("");
                this.defaults.push(name + " = default!");
            }
        }
    }

    support(name: string): string {
        return this.runtime && !this.hidden.contains(name) && !this.scope.contains(name)
            ? name
            : "global::Tsonic.Runtime." + name;
    }

    spelling(name: string): string {
        const prefix = "global::Tsonic.Runtime.";
        if (!this.runtime || !name.contains(prefix)) {
            return name;
        }
        const parts = name.split(prefix);
        let result = parts[0];
        for (let i: uint32 = 1; i < parts.len(); i += 1) {
            const part = parts[i];
            let id = "";
            for (const character of part) {
                const code = character.code;
                if (code === 60 || code === 62 || code === 44 || code === 91 || code === 63) {
                    break;
                }
                id += fromCode(code) ?? "";
            }
            if (id.contains(".") || this.hidden.contains(id) || this.scope.contains(id)) {
                result += prefix;
            }
            result += part;
        }
        return result;
    }

    product(id: uint32): string {
        const name = this.products.get(id);
        if (name === null) {
            throw new Error("Missing C# product");
        }
        return name;
    }

    field(name: string, index: uint32): string {
        const cells: borrow<Set<uint32> | null> = this.cellFields.get(name);
        const physical = this.physicalField(name, index);
        return cells !== null && cells.contains(index) ? physical + ".value" : physical;
    }

    physicalField(name: string, index: uint32): string {
        const fields: borrow<string[] | null> = this.fields.get(name);
        if (fields === null || index >= fields.len()) {
            throw new Error("Missing C# field");
        }
        return fields[index];
    }

    member(id: uint32 | null, index: uint32): string {
        return id === null ? `f${index}` : this.field(this.product(id), index);
    }

    admission(): string {
        const root = this.root;
        if (root === null) {
            throw new Error("Missing selected pending frame");
        }
        return root.executor.isEmpty()
            ? "CompilerServices.AdmitRoot"
            : `(root, independent) => CompilerServices.AdmitRoot(${this.executor.caller}, root, independent)`;
    }

    qualified(id: uint32): string {
        const owner = this.containers.get(id);
        if (owner === null) {
            throw new Error("Missing C# static method owner");
        }
        const prefix = this.scope.contains(owner) || this.hidden.contains(owner) ? "global::Tsonic.Generated." : "";
        return prefix + owner + "." + this.method(id);
    }

    method(id: uint32): string {
        const name = this.methods.get(id);
        if (name === null) {
            throw new Error("Missing method name");
        }
        return name;
    }

    enter(this: mut<Symbols>, row: Routine): void {
        this.executor.caller = row.caller;
        this.lists.clear();
        this.policies.clear();
        this.nullable.clear();
        let taken = new Set<string>();
        for (const name of row.taken) {
            taken.insert(name);
        }
        // Some shared binding slots never become locals in C#. Only
        // number actual declarations, keeping captured and backed names fixed.
        let visible = new Set<uint32>();
        for (const statement of row.statements) {
            if (is<Declare | ForEach>(statement)) {
                visible.insert(statement.variable);
            } else if (is<Try>(statement)) {
                const fault = statement.fault;
                if (fault !== null) {
                    visible.insert(fault);
                }
            }
        }
        let inputs = new Set<uint32>();
        const receiver = row.receiver;
        if (receiver !== null) {
            inputs.insert(receiver);
        }
        for (const id of row.inputs) {
            inputs.insert(id);
        }
        for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
            const slot = row.variables[i];
            if (slot.suggestion.isEmpty() || slot.captured || !slot.backing.isEmpty() || inputs.contains(i)) {
                visible.remove(i);
            } else {
                taken.remove(slot.name);
            }
        }
        let chosen = new Map<uint32, string>();
        let seen = new Set<string>();
        let repeated = new Set<string>();
        for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
            if (!visible.contains(i)) {
                continue;
            }
            let stem = row.variables[i].suggestion;
            if (taken.contains(stem) || seen.contains(stem)) {
                const alternatives: borrow<string[] | null> = row.alternatives.get(i);
                if (alternatives !== null) {
                    for (const candidate of alternatives) {
                        if (!taken.contains(candidate) && !seen.contains(candidate)) {
                            stem = candidate;
                            break;
                        }
                    }
                }
            }
            if (!seen.insert(stem)) {
                repeated.insert(stem);
            }
            chosen.set(i, stem);
        }
        for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
            const slot = row.variables[i];
            let name = slot.name;
            const stem = chosen.get(i);
            if (stem !== null) {
                const first: uint32 = taken.contains(stem) ? 2 : repeated.contains(stem) ? slot.firstSuffix : 0;
                name = available(stem, first, taken);
            }
            this.slots[i] = !row.explicitReceiver && row.receiver !== null && row.receiver === i ? "this" : name;
            this.backing[i] = slot.backing;
            if (!slot.backing.isEmpty()) {
                taken.insert(slot.backing);
                this.slots[i] = slot.backing + ".Value";
            }
            this.defaults[i] = this.slots[i] + " = default!";
            if (!slot.optional.isEmpty()) {
                this.nullable.insert(i);
            }
            const item = slot.type;
            if (item.block) {
                const policy = this.executor.policy(item.policy);
                if (!policy.isEmpty()) {
                    this.policies.set(i, policy);
                }
            }
            if (!item.listForm.isEmpty() && item.listForm !== "slice") {
                this.lists.set(i, item.listForm);
            }
        }
        this.patternLocal = distinct("arm", taken);
        this.cleanupFailure = distinct("failure", taken);
        this.taskFailure = distinct("error", taken);
        this.received = distinct("received", taken);
        this.scope = move(taken);
    }

    site(method: uint32, index: uint32 | null): string {
        if (index === null) {
            return "";
        }
        const offset = this.offsets.get(method);
        if (offset === null) {
            throw new Error("Missing check site range");
        }
        return `${this.support("FaultSites")}.ExternalFault(${offset + index}U)`;
    }
}

export function typeName(type: Type): string {
    const name = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
    if (!type.refReturn.isEmpty()) {
        return type.refReturn + name;
    }
    return type.address ? `Loan<${name}>` : name;
}

function conflicts(tree: Tree, types: Struct[]): Set<string> {
    let hidden = new Set<string>();
    for (const type of types) {
        for (const name of type.names) {
            hidden.insert(name);
        }
    }
    for (const row of tree.methods) {
        if (!row.authored.isEmpty()) {
            hidden.insert(row.authored);
        }
    }
    return move(hidden);
}

// Shared supplies logical components. A package cannot inject a rooted
// path or a directory change into the native project.
function safePath(path: string): string {
    let parts: string[] = [];
    for (const part of path.split("/")) {
        let leaf = "";
        for (const character of part) {
            const code = character.code;
            const invalid =
                code < 32 ||
                code === 34 ||
                code === 42 ||
                code === 58 ||
                code === 60 ||
                code === 62 ||
                code === 63 ||
                code === 92 ||
                code === 124;
            leaf += invalid ? "_" : (fromCode(code) ?? "_");
        }
        if (leaf.isEmpty() || leaf === "." || leaf === "..") {
            leaf = "_";
        }
        parts.push(leaf);
    }
    return parts.join("/");
}

function available(stem: string, start: uint32, taken: mut<Set<string>>): string {
    if (start === 0) {
        return distinct(stem, taken);
    }
    for (let n: uint32 = start; ; n += 1) {
        const name = numberedName(stem, n);
        if (taken.insert(name)) {
            return name;
        }
    }
}
