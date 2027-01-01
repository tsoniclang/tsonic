import { type Applied } from "../tree/applied.js";
import { receiverLoan, stableAliases } from "../tree/routine.js";
import { Invoke, Reference, Aggregate, Syntax, type Operand } from "../tree/expression.js";
import { Imports } from "../tree/names.js";
import { quoted } from "./machine/words.js";
import {
    Declare,
    ForEach,
    For,
    While,
    If,
    Try,
    Switch,
    BlockStatement,
    type Reader,
    type Statement,
} from "../tree/statement.js";
import { ExecutorInputs } from "./runtime/executor.js";
import { type Struct, distinct, identifierKey, initial, reserveStorage, suffixed } from "../tree/item.js";
import type { Type } from "../tree/type.js";
import type { Tree, RootCalls, SourceFiles } from "../tree/tree.js";
import type { Routine } from "../tree/routine.js";

// Slot numbers restart at zero in every routine. Share their spellings
// across this output without keeping any names alive between projects.
export class Symbols {
    executor: ExecutorInputs;
    readonly root: RootCalls | null;
    readonly runtime: boolean;
    readonly locations: boolean;
    // From the folder of a generated file to the folder of the project. Empty without sources on disk.
    sourceRoot: string;
    readonly hidden: Set<string>;
    instanceNames: Map<uint32, Set<string>>;
    scope: Set<string>;
    // The structs whose constructor the program uses.
    constructed: Set<uint32>;
    cellFields: Map<uint32, Set<uint32>>;
    indirectFields: Map<uint32, Set<uint32>>;
    readonly payloads: Map<uint32, string>;
    readonly tags: Map<uint32, string>;
    constructorsByArm: Map<uint32, Map<uint32, string>>;
    overloaded: Set<uint32>;
    products: Map<uint32, uint32>;
    // Map<string, uint, …> for the number of that closed type.
    spellings: Map<uint32, string>;
    fields: Map<uint32, string[]>;
    bodies: Map<string, string[]>;
    interfaces: Map<string, string[]>;
    implementations: Set<uint32>;
    readonly constructors: Set<uint32>;
    readonly holders: Map<uint32, string>;
    readonly members: Set<uint32>;
    readonly storedReceivers: Set<uint32>;
    readonly extensions: Set<uint32>;
    readonly environmentEnds: Set<uint32>;
    readonly methods: Map<uint32, string>;
    readonly modules: SourceFiles;
    readonly containers: Map<uint32, string>;
    active: uint32 | null;
    host: string;
    imports: Map<uint32, Imports>;
    rows: Map<uint32, uint32>;
    backing: string[];
    patternLocal: string;
    cleanupFailure: string;
    taskFailure: string;
    received: string;
    lists: Map<uint32, string>;
    policies: Map<uint32, string>;
    aliases: Map<uint32, uint32>;
    slots: string[];
    defaults: string[];
    constants: Map<uint32, string>;
    absent: Set<uint32>;
    constantCells: Set<uint32>;
    constantOwners: Map<uint32, string>;
    supportImports: string;

    readonly applications: Map<uint32, Applied>;
    // The End of each generic struct, by the number of the struct.
    ends: Map<uint32, string[]>;

    constructor(
        tree: Tree,
        types: Struct[],
        runtime: boolean,
        modules: owned<SourceFiles>,
        applications: owned<Map<uint32, Applied>>,
    ) {
        let scopes = memberScopes(modules);
        this.modules = move(modules);
        this.active = null;
        this.applications = move(applications);
        this.ends = new Map<uint32, string[]>();
        this.host = "";
        this.imports = new Map<uint32, Imports>();
        this.executor = new ExecutorInputs(tree);
        this.root = tree.root;
        this.runtime = runtime;
        this.locations = false;
        this.sourceRoot = "";
        this.hidden = conflicts(tree, types, this.modules);
        this.instanceNames = new Map<uint32, Set<string>>();
        this.scope = new Set<string>();
        this.cellFields = new Map<uint32, Set<uint32>>();
        this.indirectFields = new Map<uint32, Set<uint32>>();
        this.products = new Map<uint32, uint32>();
        this.spellings = new Map<uint32, string>();
        this.payloads = payloadFields(types);
        this.tags = tagNames(this.payloads);
        this.fields = new Map<uint32, string[]>();
        this.constructed = new Set<uint32>();
        let constructors = new Set<uint32>();
        let holders = new Map<uint32, string>();
        let members = new Set<uint32>();
        let storedReceivers = new Set<uint32>();
        let extensions = new Set<uint32>();
        let names = new Map<uint32, string>();
        let containers = new Map<uint32, string>();
        const repeated = methodContainers(tree, this.modules, containers);
        reserveDefinitions(tree, this.modules, scopes, names);
        for (const row of tree.methods) {
            const formal = row.receiver;
            const built = formal === null ? null : row.variables[formal].type.product;
            if (row.constructs && built !== null) {
                this.constructed.insert(built);
            }
            if (row.constructs && !row.explicitReceiver && formal !== null) {
                constructors.insert(row.method);
            }
            if (formal !== null && !row.explicitReceiver) {
                holders.set(row.method, row.variables[formal].type.keyword.split("<")[0]);
            }
            if (formal !== null && row.variables[formal].type.address) {
                storedReceivers.insert(row.method);
            }
            if (formal !== null && extension(row, formal)) {
                extensions.insert(row.method);
            }
            if (formal !== null && !row.explicitReceiver && !row.constructs) {
                members.insert(row.method);
            }
            if (row.lexical) {
                names.set(row.method, row.authored);
                continue;
            }
            if (row.authored.isEmpty() || names.containsKey(row.method)) {
                continue;
            }
            if (formal !== null && !row.explicitReceiver) {
                names.set(row.method, row.authored);
            } else {
                const owner = containers.get(row.method);
                if (owner === null) {
                    throw new Error("Missing C# declaration scope");
                }
                const extended = repeated.contains(owner + "." + row.authored) && !row.application.isEmpty();
                const stem = extended ? row.application : row.authored;
                if (identifierKey(stem) !== identifierKey(this.modules.owners[row.sourceModule])) {
                    names.set(row.method, distinct(stem, scopes[row.sourceModule]));
                }
            }
        }
        for (const row of tree.methods) {
            if (!row.authored.isEmpty() && !names.containsKey(row.method)) {
                const stem = identifierKey(row.authored) + "Func";
                names.set(row.method, distinct(stem, scopes[row.sourceModule]));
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
        this.extensions = move(extensions);
        let ends = new Set<uint32>();
        for (const row of tree.environments) {
            ends.insert(row.method);
        }
        this.environmentEnds = move(ends);
        this.bodies = new Map<string, string[]>();
        this.interfaces = new Map<string, string[]>();
        this.implementations = new Set<uint32>();
        this.constructors = move(constructors);
        this.holders = move(holders);
        this.patternLocal = "arm";
        this.cleanupFailure = "failure";
        this.taskFailure = "error";
        this.received = "received";
        this.lists = new Map<uint32, string>();
        this.policies = new Map<uint32, string>();
        this.aliases = new Map<uint32, uint32>();
        this.slots = ["value"];
        this.rows = new Map<uint32, uint32>();
        this.backing = [""];
        this.defaults = ["value = default!"];
        this.constants = new Map<uint32, string>();
        this.constantOwners = new Map<uint32, string>();
        this.absent = new Set<uint32>();
        this.constantCells = new Set<uint32>();
        this.supportImports = "";
        this.overloaded = overloads(tree);
        this.constructorsByArm = new Map<uint32, Map<uint32, string>>();
        this.defineConstants(tree, scopes);
        for (const type of tree.structs) {
            this.products.set(type.key, type.value.struct());
            this.spellings.set(type.key, type.value.keyword);
        }
        this.installTypes(types);
        this.positions(tree);
    }

    private installTypes(this: mut<Symbols>, types: Struct[]): void {
        for (const type of types) {
            let backed = new Set<uint32>();
            let indirect = new Set<uint32>();
            for (let i: uint32 = 0; i < type.fields.len(); i += 1) {
                if (type.fields[i].cell || type.fields[i].indirect || type.properties.contains(i)) {
                    indirect.insert(i);
                }
                if (type.fields[i].cell && !type.fields[i].address) {
                    backed.insert(i);
                }
            }
            if (indirect.len() !== 0) {
                this.indirectFields.set(type.type.struct(), move(indirect));
            }
            if (backed.len() !== 0) {
                this.cellFields.set(type.type.struct(), move(backed));
            }
            if (type.tags.len() !== 0) {
                let factories = new Map<uint32, string>();
                let reserved = new Set<string>();
                reserved.insert(type.stem);
                for (const tag of type.tags) {
                    if (type.namedArms.contains(tag)) {
                        factories.set(tag, distinct("From" + this.tags[tag], reserved));
                    } else {
                        factories.set(tag, "");
                    }
                }
                this.constructorsByArm.set(type.type.struct(), move(factories));
            }
            let members: string[] = [];
            let names = new Set<string>();
            if (type.type.retained) {
                reserveStorage(names, type.type.storageSuffix);
            }
            for (const name of type.names) {
                names.insert(identifierKey(name));
                members.push(name);
            }
            this.fields.set(type.type.struct(), move(members));
            this.instanceNames.set(type.type.struct(), move(names));
        }
    }

    private defineConstants(this: mut<Symbols>, tree: Tree, scopes: mut<Map<uint32, Set<string>>>): void {
        for (const item of tree.constants) {
            const module = item.module;
            if (module === null) {
                this.constants.set(item.id, `CompilerServices.C${item.id}.Storage`);
            } else {
                const owner = this.modules.owners[module];
                this.constantOwners.set(item.id, this.modules.spaces[module] + "." + owner);
                if (identifierKey(owner) !== identifierKey(item.name)) {
                    this.constants.set(item.id, distinct(item.name, scopes[module]));
                }
            }
        }
        for (const item of tree.constants) {
            const module = item.module;
            if (module !== null && !this.constants.containsKey(item.id)) {
                this.constants.set(item.id, distinct(identifierKey(item.name) + "Value", scopes[module]));
            }
        }
    }

    private positions(this: mut<Symbols>, tree: Tree): void {
        let index: uint32 = 0;
        for (const row of tree.methods) {
            this.rows.set(row.method, index);
            index += 1;
            while (this.slots.len() < row.variables.len()) {
                const name = "";
                this.slots.push(name);
                this.backing.push("");
                this.defaults.push(name + " = default!");
            }
        }
    }

    tag(armIndex: uint32): string {
        const owner = this.active === null || this.hides("UnionTag") ? "global::Tsonic.Generated.UnionTag" : "UnionTag";
        return owner + "." + this.tags[armIndex];
    }

    tagDeclarations(): string {
        if (this.tags.len() <= 1) {
            return "";
        }
        let lines: string[] = ["internal static class UnionTag", "{"];
        for (const tag of this.tags) {
            lines.push(`    internal const uint ${tag.value} = ${tag.key}U;`);
        }
        lines.push("}");
        return lines.join("\n") + "\n";
    }

    arm(armIndex: uint32): string {
        return this.payloads[armIndex];
    }

    private hides(name: string): boolean {
        const active = this.active;
        return (
            this.scope.contains(name) ||
            (active === null ? this.hidden.contains(name) : this.imports[active].visible.contains(name))
        );
    }

    support(name: string): string {
        return this.runtimePrefix(name) + name;
    }

    private runtimePrefix(name: string): string {
        if (this.runtime && !this.hides(name)) {
            return "";
        }
        const active = this.active;
        if (active !== null) {
            const alias = this.imports[active].runtimeAlias;
            if (!alias.isEmpty() && !this.scope.contains(alias)) {
                return alias + ".";
            }
        }
        return "global::Tsonic.Runtime.";
    }

    spelling(type: string): string {
        const active = this.active;
        const name = active === null ? type : this.imports[active].spelling(type);
        const prefix = "global::Tsonic.Runtime.";
        if (!this.runtime || !name.contains(prefix)) {
            return name;
        }
        const parts = name.split(prefix);
        let result = parts[0];
        for (let i: uint32 = 1; i < parts.len(); i += 1) {
            const part = parts[i];
            const id = runtimeHead(part);
            result += (id.isEmpty() || id.contains(".") ? prefix : this.runtimePrefix(id)) + part;
        }
        return result;
    }

    closed(id: uint32): string {
        const name = this.spellings.get(id);
        if (name === null) {
            throw new Error("Missing the spelling of a closed type");
        }
        return name;
    }

    product(id: uint32): uint32 {
        const name = this.products.get(id);
        if (name === null) {
            throw new Error("Missing C# product");
        }
        return name;
    }

    field(struct: uint32, index: uint32): string {
        const cells: borrow<Set<uint32> | null> = this.cellFields.get(struct);
        const physical = this.physicalField(struct, index);
        return cells !== null && cells.contains(index) ? physical + ".value" : physical;
    }

    physicalField(struct: uint32, index: uint32): string {
        const fields: borrow<string[] | null> = this.fields.get(struct);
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

    collect(this: mut<Symbols>, tree: Tree, types: Struct[]): void {
        let files = new Map<uint32, Imports>();
        let classes = new Map<string, string[]>();
        this.supportImports = supportDirectives(this.modules);
        for (const name of this.modules.owners) {
            files.set(name.key, new Imports());
            let members: string[] = [];
            classes.set(this.modules.spaces[name.key] + "." + name.value, move(members));
        }
        for (const member of this.containers) {
            classes[member.value].push(this.method(member.key));
        }
        for (const item of types) {
            importFields(files, this.modules, item);
        }
        for (const item of tree.constants) {
            const home = item.module;
            if (home !== null) {
                importType(files[home], this.modules, item.type.keyword);
                importInitializer(files[home], this.modules, item.value);
                classes[this.modules.spaces[home] + "." + this.modules.owners[home]].push(this.constants[item.id]);
            }
        }
        for (const row of tree.methods) {
            const id = row.sourceModule;
            importType(files[id], this.modules, row.result.keyword);
            for (const input of row.variables) {
                importType(files[id], this.modules, input.type.keyword);
            }
            for (const type of row.expressionTypes) {
                importType(files[id], this.modules, type.keyword);
            }
            const receiver = row.receiver;
            if (receiver !== null && !row.explicitReceiver && !row.constructs) {
                const owner = row.variables[receiver].type.struct();
                this.instanceNames[owner].insert(identifierKey(row.authored));
            }
            const current = this.containers.get(row.method) ?? "";
            for (const expression of row.expressions) {
                if (is<Syntax>(expression)) {
                    if (!expression.qualifier.isEmpty()) {
                        importType(files[id], this.modules, expression.qualifier);
                    }
                    if (!expression.typeArgument.isEmpty()) {
                        importType(files[id], this.modules, expression.typeArgument);
                    }
                }
                if (is<Aggregate>(expression)) {
                    importInitializer(files[id], this.modules, expression);
                    if (expression.armIndex !== null && expression.armIndex === 0) {
                        this.absent.insert(expression.type.struct());
                    }
                }
                if (is<Reference>(expression) && expression.constant) {
                    if (expression.lend || (expression.arm !== null && !expression.scalarArm)) {
                        this.constantCells.insert(expression.slot);
                    }
                    const source = this.constantOwners.get(expression.slot);
                    if (source !== null && source !== current) {
                        files[id].usingClasses.insert(source);
                    }
                }
                if (is<Invoke>(expression)) {
                    const applied: borrow<Applied | null> = expression.applied;
                    if (applied !== null) {
                        for (const type of applied.owner) {
                            importType(files[id], this.modules, type);
                        }
                        for (const type of applied.own) {
                            importType(files[id], this.modules, type);
                        }
                    }
                    for (let i: uint32 = 0; i < expression.arguments.len(); i += 1) {
                        const arg: borrow<Operand> = expression.arguments[i];
                        if (
                            is<Reference>(arg) &&
                            arg.constant &&
                            i < expression.modes.len() &&
                            expression.modes[i] === "loan"
                        ) {
                            this.constantCells.insert(arg.slot);
                            const home = this.constantOwners.get(arg.slot);
                            if (home !== null && home !== current) {
                                files[id].usingClasses.insert(home);
                            }
                        }
                    }
                }
                if (
                    is<Invoke>(expression) &&
                    expression.direct &&
                    !expression.lexical &&
                    !expression.native &&
                    expression.slot === null
                ) {
                    const owner = this.containers.get(expression.method);
                    if (owner !== null && owner !== current) {
                        files[id].usingClasses.insert(owner);
                    }
                }
            }
        }
        for (const name of this.modules.owners) {
            const id = name.key;
            const local = this.modules.spaces[id] + "." + name.value;
            for (const member of classes[local]) {
                files[id].bind(member, local);
            }
            let imports: string[] = [];
            for (const other of files[id].usingClasses) {
                imports.push(other);
            }
            for (const other of imports) {
                for (const member of classes[other]) {
                    files[id].bind(member, other);
                }
            }
        }
        this.imports = move(files);
    }

    qualifier(type: string): string {
        const name = this.spelling(type);
        const active = this.active;
        const owner = this.modules.products.get(type);
        if (
            active !== null &&
            owner !== null &&
            name === (this.modules.declared.get(type) ?? type) &&
            (this.scope.contains(identifierKey(name)) || this.imports[active].bindings.containsKey(name))
        ) {
            return "global::" + owner + "." + name;
        }
        return name;
    }

    constant(id: uint32): string {
        const name = this.constants[id];
        const owner = this.constantOwners.get(id);
        return owner === null ? name : this.reference(owner, name);
    }

    qualified(id: uint32): string {
        const owner = this.containers.get(id);
        if (owner === null) {
            throw new Error("Missing C# static method owner");
        }
        if (this.extensions.contains(id)) {
            return "global::" + owner + "." + this.method(id);
        }
        return this.reference(owner, this.method(id));
    }

    // A call from outside of a body, with the closed types of the application.
    applied(id: uint32): string {
        const row: borrow<Applied | null> = this.applications.get(id);
        if (row === null) {
            return this.qualified(id);
        }
        return this.qualified(row.body) + this.arguments(row.body, row.owner, row.own);
    }

    // The name of the struct that a constructor or a member stands in.
    structOf(id: uint32): string {
        return this.spelling(this.holder(id));
    }

    // Its name before a file shortens it.
    holder(id: uint32): string {
        const row = this.holders.get(id);
        if (row === null) {
            throw new Error("Missing the struct of a member");
        }
        return row;
    }

    body(id: uint32): uint32 {
        const row: borrow<Applied | null> = this.applications.get(id);
        return row === null ? id : row.body;
    }

    // Map<string, uint, …> behind `new Map`.
    ownerOf(row: Applied | null): string {
        return row === null || row.owner.len() === 0 ? "" : "<" + this.spelling(row.owner.join(", ")) + ">";
    }

    given(row: Applied | null): string {
        // C# reads the arguments of a struct from the receiver of an extension method.
        if (row === null || (row.own.len() === 0 && this.extensions.contains(row.body))) {
            return "";
        }
        return this.arguments(row.body, row.owner, row.own);
    }

    // A member has the parameters of its struct already. A static function repeats them.
    arguments(method: uint32, owner: string[], own: string[]): string {
        let names: string[] = [];
        if (!this.members.contains(method)) {
            for (const name of owner) {
                names.push(this.spelling(name));
            }
        }
        for (const name of own) {
            names.push(this.spelling(name));
        }
        return names.len() === 0 ? "" : "<" + names.join(", ") + ">";
    }

    private reference(owner: string, name: string): string {
        const active = this.active;
        if (active !== null && !this.scope.contains(identifierKey(name))) {
            if (
                owner === this.host ||
                (this.imports[active].usingClasses.contains(owner) &&
                    (this.imports[active].bindings.get(name) ?? "") === owner)
            ) {
                return name;
            }
        }
        return "global::" + owner + "." + name;
    }

    method(id: uint32): string {
        const name = this.methods.get(id);
        if (name === null) {
            throw new Error("Missing method name");
        }
        return name;
    }

    enter(this: mut<Symbols>, row: Routine): void {
        this.active = row.sourceModule;
        this.host = this.containers.get(row.method) ?? "";
        this.executor.caller = row.caller;
        this.executor.demanded = !row.executor.isEmpty();
        this.lists.clear();
        this.policies.clear();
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
        this.aliases = stableAliases(row);
        for (const alias of this.aliases) {
            visible.remove(alias.key);
        }
        const chosen = localNames(row, visible, taken);
        for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
            const slot = row.variables[i];
            const name = chosen.get(i) ?? slot.name;
            if (chosen.containsKey(i)) {
                taken.insert(name);
            }
            if (name.startsWith("@")) {
                taken.insert(identifierKey(name));
            }
            this.slots[i] = !row.explicitReceiver && row.receiver !== null && row.receiver === i ? "this" : name;
            this.backing[i] = slot.backing;
            if (!slot.backing.isEmpty()) {
                taken.insert(slot.backing);
                this.slots[i] = slot.backing + ".Value";
            }
            this.defaults[i] = this.slots[i] + " = default!";
            const item = slot.type;
            if (item.block) {
                const policy = this.spelling(this.executor.of(item));
                if (!policy.isEmpty()) {
                    this.policies.set(i, policy);
                }
            }
            if (!item.listForm.isEmpty() && item.listForm !== "slice") {
                this.lists.set(i, item.listForm);
            }
        }
        for (const alias of this.aliases) {
            this.slots[alias.key] = this.slots[alias.value];
            this.defaults[alias.key] = this.defaults[alias.value];
        }
        this.patternLocal = distinct("arm", taken);
        this.cleanupFailure = distinct("failure", taken);
        this.taskFailure = distinct("error", taken);
        this.received = distinct("received", taken);
        if (receiver !== null && !row.explicitReceiver) {
            const owner = row.variables[receiver].type.struct();
            const members: borrow<Set<string> | null> = this.instanceNames.get(owner);
            if (members !== null) {
                for (const name of members) {
                    taken.insert(name);
                }
            }
        }
        this.scope = move(taken);
    }

    site(row: Routine, index: uint32 | null): string {
        if (!this.locations || index === null || row.expressionSites.len() === 0) {
            return "";
        }
        const at = row.expressionSites[index];
        return at.hidden ? "" : quoted(`${at.path}:${at.line}:${at.column}`);
    }
}

export function siteArgument(site: string): string {
    return site.isEmpty() ? "" : ", " + site;
}

export function typeName(type: Type): string {
    const name = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
    if (!type.refReturn.isEmpty()) {
        return type.refReturn + name;
    }
    return type.address ? `Loan<${name}>` : name;
}

function conflicts(tree: Tree, types: Struct[], modules: SourceFiles): Set<string> {
    let hidden = new Set<string>();
    for (const file of modules.owners) {
        hidden.insert(identifierKey(file.value));
    }
    for (const type of types) {
        hidden.insert(identifierKey(type.stem));
        if (type.tags.len() !== 0) {
            continue;
        }
        for (const name of type.names) {
            hidden.insert(identifierKey(name));
        }
    }
    for (const row of tree.methods) {
        if (!row.authored.isEmpty()) {
            hidden.insert(identifierKey(row.authored));
        }
    }
    return move(hidden);
}

// Only native braces create a local declaration space. A saved prefix
// can have several block entries. Its first emitted parent owns the name.
class LocalSpace {
    readonly parent: uint32;
    slots: uint32[];
    names: Set<string>;

    constructor(parent: uint32) {
        this.parent = parent;
        this.slots = [];
        this.names = new Set<string>();
    }
}

function claim(spaces: mut<LocalSpace[]>, id: uint32, name: string): boolean {
    let at = id;
    while (true) {
        if (spaces[at].names.contains(name)) {
            return false;
        }
        if (at === 0) {
            return spaces[id].names.insert(name);
        }
        at = spaces[at].parent;
    }
}

function pickLocal(row: Routine, slot: uint32, spaces: mut<LocalSpace[]>, id: uint32): string {
    const stem = row.variables[slot].suggestion;
    const authored = row.variables[slot].fromSource;
    const alternatives: borrow<string[] | null> = row.alternatives.get(slot);
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        const escaped = pass !== 0;
        if ((!authored && stem.startsWith("@")) === escaped && claim(spaces, id, stem)) {
            return stem;
        }
        if (alternatives !== null) {
            for (const word of alternatives) {
                if (word.startsWith("@") === escaped && claim(spaces, id, word)) {
                    return word;
                }
            }
        }
    }
    for (let n: uint32 = 2; ; n += 1) {
        const next = suffixed(stem, n);
        if (claim(spaces, id, next)) {
            return next;
        }
    }
}

function localNames(row: Routine, visible: Set<uint32>, reserved: Set<string>): Map<uint32, string> {
    let chosen = new Map<uint32, string>();
    if (visible.len() === 0) {
        return move(chosen);
    }
    let spaces: LocalSpace[] = [];
    spaces.push(new LocalSpace(0));
    let positions = new Map<uint32, uint32>();
    let assigned = new Set<uint32>();
    let queue: uint32[] = [0];
    positions.set(0, 0);
    for (let cursor: uint32 = 0; cursor < queue.len(); cursor += 1) {
        const i = queue[cursor];
        const space = positions[i];
        for (const id of row.blocks[i].nodes) {
            const node: borrow<Statement> = row.statements[id];
            if (is<If>(node)) {
                queue.push(node.yes);
                positions.set(node.yes, spaces.len());
                spaces.push(new LocalSpace(space));
                const other = node.no;
                if (other !== null) {
                    queue.push(other);
                    positions.set(other, spaces.len());
                    spaces.push(new LocalSpace(space));
                }
            } else if (is<While | For | ForEach>(node)) {
                queue.push(node.body);
                positions.set(node.body, spaces.len());
                spaces.push(new LocalSpace(space));
            } else if (is<BlockStatement>(node)) {
                queue.push(node.block);
                positions.set(node.block, space);
            } else if (is<Switch>(node)) {
                const section = spaces.len();
                spaces.push(new LocalSpace(space));
                for (const arm of node.arms) {
                    queue.push(arm.body);
                    positions.set(arm.body, section);
                }
            } else if (is<Try>(node)) {
                let edges: (uint32 | null)[] = [node.body, node.handler, node.finalizer, node.closing];
                const reader: borrow<Reader | null> = node.reader;
                if (reader !== null) {
                    edges.push(reader.continuation);
                }
                for (const target of edges) {
                    if (target !== null) {
                        queue.push(target);
                        positions.set(target, space);
                    }
                }
            } else if (is<Declare>(node) && visible.contains(node.variable) && assigned.insert(node.variable)) {
                spaces[space].slots.push(node.variable);
            }
        }
    }
    for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
        if (visible.contains(i) && !assigned.contains(i)) {
            spaces[0].slots.push(i);
        }
    }
    for (const fixed of reserved) {
        spaces[0].names.insert(fixed);
    }
    for (let i: uint32 = 0; i < spaces.len(); i += 1) {
        for (let pass: uint32 = 0; pass < 2; pass += 1) {
            for (let j: uint32 = 0; j < spaces[i].slots.len(); j += 1) {
                const slot = spaces[i].slots[j];
                if (row.variables[slot].fromSource === (pass === 0)) {
                    chosen.set(slot, pickLocal(row, slot, spaces, i));
                }
            }
        }
    }
    return move(chosen);
}

function reserveDefinitions(
    tree: Tree,
    modules: SourceFiles,
    scopes: mut<Map<uint32, Set<string>>>,
    names: mut<Map<uint32, string>>,
): void {
    let groups = new Map<string, Set<string>>();
    for (const row of tree.methods) {
        if (
            row.lexical ||
            row.ownerParameters.len() + row.ownParameters.len() === 0 ||
            row.authored.isEmpty() ||
            (row.receiver !== null && !row.explicitReceiver)
        ) {
            continue;
        }
        const module = row.sourceModule;
        const key = `${module}.${row.ownerParameters.len() + row.ownParameters.len()}`;
        if (!groups.containsKey(key)) {
            groups.set(key, new Set<string>());
        }
        const stem =
            identifierKey(row.authored) === identifierKey(modules.owners[module])
                ? identifierKey(row.authored) + "Func"
                : row.authored;
        const name = distinct(stem, groups[key]);
        scopes[module].insert(name);
        names.set(row.method, name);
    }
}

function methodContainers(tree: Tree, modules: SourceFiles, containers: mut<Map<uint32, string>>): Set<string> {
    let scopedNames = new Set<string>();
    let repeated = new Set<string>();
    for (const row of tree.methods) {
        if (!row.lexical && (row.receiver === null || row.explicitReceiver)) {
            const owner = modules.owners.get(row.sourceModule);
            if (owner === null) {
                throw new Error("Missing C# module");
            }
            const full = modules.spaces[row.sourceModule] + "." + owner;
            containers.set(row.method, full);
            const key = full + "." + row.authored;
            if (!scopedNames.insert(key)) {
                repeated.insert(key);
            }
        }
    }
    return move(repeated);
}

function supportDirectives(modules: SourceFiles): string {
    let support = new Imports();
    let hosts = new Set<string>();
    for (const host of modules.owners) {
        hosts.insert(identifierKey(host.value));
    }
    for (const family of modules.families) {
        support.usingNames.insert(family.value);
    }
    for (const product of modules.products) {
        support.usingNames.insert(product.value);
        const declared = modules.declared.get(product.key);
        if (declared !== null) {
            support.declared.set(product.key, declared);
        }
        if (declared !== null || (product.value !== "Tsonic.Generated" && hosts.contains(identifierKey(product.key)))) {
            support.products.set(product.key, product.value);
            support.aliases.set(product.key, product.key);
        }
    }
    return support.directives();
}

function memberScopes(modules: SourceFiles): Map<uint32, Set<string>> {
    let scopes = new Map<uint32, Set<string>>();
    for (const owner of modules.owners) {
        let scope = new Set<string>();
        scope.insert(owner.value);
        scopes.set(owner.key, move(scope));
    }
    return move(scopes);
}

function overloads(tree: Tree): Set<uint32> {
    let seen = new Map<string, uint32>();
    let repeated = new Set<uint32>();
    for (const row of tree.methods) {
        if (row.receiver === null || row.explicitReceiver) {
            continue;
        }
        const owner = row.variables[row.receiver].type.keyword;
        const name = row.constructs ? ".ctor" : row.authored;
        const key = `${owner}.${name}/${row.inputs.len()}`;
        const other = seen.get(key);
        if (other === null) {
            seen.set(key, row.method);
        } else {
            repeated.insert(other);
            repeated.insert(row.method);
        }
    }
    return move(repeated);
}

function tagNames(payloads: Map<uint32, string>): Map<uint32, string> {
    let names = new Map<uint32, string>();
    let taken = new Set<string>();
    taken.insert("UnionTag");
    taken.insert("Absent");
    names.set(0, "Absent");
    for (const part of payloads) {
        if (part.key !== 0) {
            const stem = initial(identifierKey(part.value), true);
            names.set(part.key, distinct(stem, taken));
        }
    }
    return move(names);
}

function payloadFields(types: Struct[]): Map<uint32, string> {
    let fields = new Map<uint32, string>();
    fields.set(0, "");
    for (const type of types) {
        for (let i: uint32 = 0; i < type.tags.len(); i += 1) {
            fields.set(type.tags[i], type.names[i]);
        }
    }
    return move(fields);
}

function importFields(files: mut<Map<uint32, Imports>>, modules: SourceFiles, item: Struct): void {
    const home = modules.homes.get(item.id);
    if (home !== null) {
        if (modules.declared.containsKey(item.type.keyword)) {
            files[home].products.set(item.type.keyword, modules.spaces[home]);
        }
        for (const field of item.fields) {
            importType(files[home], modules, field.keyword);
        }
    }
}

function importInitializer(file: mut<Imports>, modules: SourceFiles, value: Operand): void {
    if (is<Aggregate>(value)) {
        importType(file, modules, value.type.keyword);
        for (const item of value.items) {
            importInitializer(file, modules, item);
        }
    }
}

// Only type spellings enter here, including CLR array and generic arguments.
function runtimeHead(part: string): string {
    let name = "";
    for (const character of part) {
        const code = character.code;
        if (code === 60 || code === 62 || code === 44 || code === 91 || code === 63) {
            break;
        }
        name += fromCode(code) ?? "";
    }
    return name;
}

function importType(file: mut<Imports>, modules: SourceFiles, type: string): void {
    const prefix = "global::Tsonic.Runtime.";
    if (type.contains(prefix)) {
        const parts = type.split(prefix);
        for (let i: uint32 = 1; i < parts.len(); i += 1) {
            file.referencedSupport.insert(runtimeHead(parts[i]));
        }
    }
    const exact = modules.products.get(type);
    if (exact !== null) {
        if (!type.contains("<")) {
            file.products.set(type, exact);
        }
        file.usingNames.insert(exact);
    }
    if (!type.contains("<") && !type.contains("[") && !type.contains("?")) {
        return;
    }
    let name = "";
    for (const character of type) {
        const c = character.code;
        if (c === 60 || c === 62 || c === 44 || c === 91 || c === 93 || c === 32 || c === 63) {
            if (!name.isEmpty()) {
                const family = c === 60 ? modules.families.get(name) : null;
                const space = modules.products.get(name);
                if (family !== null) {
                    file.usingNames.insert(family);
                } else if (space !== null) {
                    file.products.set(name, space);
                    file.usingNames.insert(space);
                }
                name = "";
            }
        } else {
            name += fromCode(c) ?? "";
        }
    }
}

// In this representation the descriptor itself is an immutable value.
// Only the referent can be replaced. An executor or closure prefix would
// change the order and a shared indirect owner would erase the receiver.
function extension(row: Routine, id: uint32): boolean {
    if (receiverLoan(row)) {
        return true;
    }
    const receiver = row.variables[id];
    return (
        receiver.type.address &&
        row.explicitReceiver &&
        !row.lexical &&
        !row.constructs &&
        row.executor.isEmpty() &&
        row.captures.len() === 0 &&
        !receiver.type.indirect &&
        receiver.mode.isEmpty() &&
        (row.inputs.len() === 0 || row.inputs[0] !== id)
    );
}
