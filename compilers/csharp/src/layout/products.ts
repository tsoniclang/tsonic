import type { TypeNames } from "@program/types/public-names";
import { className, title } from "./platform.js";
import { distinct, identifierKey } from "../tree/item.js";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import { kindList } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { applicationOf, container, containerName } from "./application.js";
import { Variable, type TypeId } from "@types/rows/type-rows";

export class Product {
    storedIn: Set<uint32>;
    storageName: string;
    storageHome: uint32 | null;
    primary: uint32;
    fixed: Set<uint32>;
    links: Map<uint32, TypeId>;
    readonly owner: uint32;
    stem: string;
    names: string[];
    actuals: string[];
    // The arguments of this closed application in the order of its parameters.
    readonly sources: TypeId[];
    policies: Set<uint32>;

    constructor(primary: uint32, owner: uint32, sources: owned<TypeId[]>) {
        this.storedIn = new Set<uint32>();
        this.storageName = "";
        this.storageHome = null;
        this.primary = primary;
        this.fixed = new Set<uint32>();
        this.links = new Map<uint32, TypeId>();
        this.owner = owner;
        this.stem = "";
        this.names = [];
        this.actuals = [];
        this.sources = move(sources);
        this.policies = new Set<uint32>();
    }

    slot(program: Program, type: TypeId): uint32 | null {
        const shape = program.types.at(type).shape;
        if (
            !is<Variable>(shape) ||
            shape.asked ||
            shape.declaration.position !== this.owner ||
            shape.position >= this.names.len()
        ) {
            return null;
        }
        return shape.position;
    }

    parameters(declaration: boolean): string {
        let names: string[] = [];
        for (let i: uint32 = 0; i < this.names.len(); i += 1) {
            if (!this.fixed.contains(i)) {
                names.push(declaration ? this.names[i] : this.actuals[i]);
            }
        }
        let at = this.names.len();
        for (const slot of this.policies) {
            if (!this.fixed.contains(slot)) {
                names.push(declaration ? this.names[slot] + "Items" : this.actuals[at]);
            }
            at += 1;
        }
        return names.len() === 0 ? "" : "<" + names.join(", ") + ">";
    }

    constraints(): string {
        let result = "";
        for (const slot of this.policies) {
            if (this.fixed.contains(slot)) {
                continue;
            }
            const name = this.names[slot];
            result += ` where ${name}Items : struct, Items<${name}>`;
        }
        return result;
    }

    connect(this: mut<Product>, program: Program, definitions: Definitions, open: TypeId, closed: TypeId): boolean {
        if (!program.types.open(open)) {
            return open.same(closed);
        }
        if (this.slot(program, open) !== null) {
            return true;
        }
        const around = container(program, open);
        if (around !== null) {
            const inside = container(program, closed);
            return (
                inside !== null &&
                inside.kind.same(around.kind) &&
                this.connect(program, definitions, around.element, inside.element)
            );
        }
        const origin = applicationOf(program, definitions, open);
        const selected = applicationOf(program, definitions, closed);
        if (
            origin === null ||
            selected === null ||
            origin.declaration !== selected.declaration ||
            origin.actuals.len() !== selected.actuals.len()
        ) {
            return false;
        }
        const known = this.links.get(open.position);
        if (known !== null) {
            return known.same(closed);
        }
        this.links.set(open.position, closed);
        for (let i: uint32 = 0; i < origin.actuals.len(); i += 1) {
            if (!this.connect(program, definitions, origin.actuals[i], selected.actuals[i])) {
                return false;
            }
        }
        return true;
    }

    member(
        this: mut<Product>,
        program: Program,
        definitions: Definitions,
        open: TypeId | null,
        closed: TypeId,
    ): boolean {
        if (open === null || this.parameter(program, definitions, open) !== null) {
            return true;
        }
        return this.connect(program, definitions, open, closed);
    }

    inherit(this: mut<Product>, program: Program, definitions: Definitions, open: TypeId, slots: uint32[]): boolean {
        const application = applicationOf(program, definitions, open);
        if (application === null) {
            return slots.len() === 0;
        }
        for (const index of slots) {
            const argument = application.actuals[index];
            if (!program.types.open(argument)) {
                continue;
            }
            const position = this.slot(program, argument);
            if (position === null) {
                return false;
            }
            this.policies.insert(position);
        }
        return true;
    }

    applied(
        program: Program,
        definitions: Definitions,
        open: TypeId | null,
        families: Map<uint32, Product>,
    ): string | null {
        const around = container(program, open);
        if (around !== null) {
            return containerName(program, around, this.applied(program, definitions, around.element, families));
        }
        if (open === null || !this.links.containsKey(open.position)) {
            return this.parameter(program, definitions, open);
        }
        const nested = families[this.links[open.position].position];
        const application = applicationOf(program, definitions, open);
        if (application === null) {
            return null;
        }
        let parts: string[] = [];
        for (let i: uint32 = 0; i < nested.names.len(); i += 1) {
            if (nested.fixed.contains(i)) {
                continue;
            }
            const name = this.applied(program, definitions, application.actuals[i], families);
            if (name === null) {
                return null;
            }
            parts.push(name.isEmpty() ? nested.actuals[i] : name);
        }
        let at = nested.names.len();
        for (const slot of nested.policies) {
            if (!nested.fixed.contains(slot)) {
                const position = this.slot(program, application.actuals[slot]);
                parts.push(
                    position === null || this.fixed.contains(position)
                        ? nested.actuals[at]
                        : this.names[position] + "Items",
                );
            }
            at += 1;
        }
        return nested.stem + "<" + parts.join(", ") + ">";
    }

    parameter(program: Program, definitions: Definitions, open: TypeId | null): string | null {
        if (open === null || !program.types.open(open)) {
            return "";
        }
        if (program.types.kind(open).same(kindList)) {
            const position = this.slot(program, program.types.argument(open, 0));
            if (position === null || !this.policies.contains(position)) {
                return null;
            }
            if (this.fixed.contains(position)) {
                return "";
            }
            const item = this.names[position];
            return `ListBlock<${item}, ${item}Items>`;
        }
        const application = applicationOf(program, definitions, open);
        if (
            application !== null &&
            application.declaration === this.owner &&
            application.actuals.len() === this.names.len()
        ) {
            for (let i: uint32 = 0; i < this.names.len(); i += 1) {
                const slot = this.slot(program, application.actuals[i]);
                if (slot === null || slot !== i) {
                    return null;
                }
            }
            return this.stem + this.parameters(true);
        }
        const index = this.slot(program, open);
        return index === null ? null : this.fixed.contains(index) ? "" : this.names[index];
    }
}

// Disjoint method demand is compatible. Only the same declared member
// can have competing selected implementations on a nominal family.
export class Members {
    readonly releases: string;
    constructorGroup: string;
    methods: Map<uint32, string>;

    constructor(releases: string) {
        this.releases = releases;
        this.constructorGroup = "";
        this.methods = new Map<uint32, string>();
    }

    join(this: mut<Members>, next: Members): boolean {
        if (
            this.releases !== next.releases ||
            (this.constructorGroup !== "" &&
                next.constructorGroup !== "" &&
                this.constructorGroup !== next.constructorGroup)
        ) {
            return false;
        }
        for (const entry of next.methods) {
            const present = this.methods.get(entry.key);
            if (present !== null && present !== entry.value) {
                return false;
            }
        }
        if (this.constructorGroup === "") {
            this.constructorGroup = next.constructorGroup;
        }
        for (const entry of next.methods) {
            this.methods.set(entry.key, entry.value);
        }
        return true;
    }
}

function dependencies(
    program: Program,
    definitions: Definitions,
    families: mut<Map<uint32, Product>>,
    owner: uint32,
): boolean {
    let links: uint32[] = [];
    for (const link of families[owner].links) {
        links.push(link.key);
    }
    for (const link of links) {
        const type = families[owner].links[link].position;
        let slots: uint32[] = [];
        const nested = families.get(type);
        if (nested === null) {
            return false;
        }
        for (const slot of nested.policies) {
            slots.push(slot);
        }
        if (!families[owner].inherit(program, definitions, new Id<TypeRow>(link), slots)) {
            return false;
        }
    }
    return true;
}

// Policy demand is monotone. A method used on just one application can
// require an additional constraint on the declaration shared by all.
export function linkPolicies(
    program: Program,
    definitions: Definitions,
    families: mut<Map<uint32, Product>>,
    owners: uint32[],
): void {
    let changed = true;
    while (changed) {
        changed = false;
        let demands = new Map<uint32, Set<uint32>>();
        let leaders = new Map<uint32, uint32>();
        let shared = new Set<uint32>();
        for (const owner of owners) {
            if (!families.containsKey(owner)) {
                continue;
            }
            const before = families[owner].policies.len();
            if (!dependencies(program, definitions, families, owner)) {
                families.remove(owner);
                changed = true;
                continue;
            }
            const family = families[owner].primary;
            if (!leaders.containsKey(family)) {
                leaders.set(family, owner);
                demands.set(family, new Set<uint32>());
            } else {
                shared.insert(family);
            }
            for (const slot of families[owner].policies) {
                demands[family].insert(slot);
            }
            changed = changed || before !== families[owner].policies.len();
        }
        for (const owner of owners) {
            if (!families.containsKey(owner)) {
                continue;
            }
            const family = families[owner].primary;
            if (!shared.contains(family)) {
                families.remove(owner);
                changed = true;
                continue;
            }
            let slots = new Set<uint32>();
            for (let i: uint32 = 0; i < families[owner].names.len(); i += 1) {
                if (demands[family].contains(i)) {
                    slots.insert(i);
                }
            }
            changed = changed || slots.len() !== families[owner].policies.len();
            families[owner].policies = move(slots);
            families[owner].primary = leaders[family];
        }
    }
}

export function fixArguments(families: mut<Map<uint32, Product>>): void {
    let varying = new Map<uint32, Set<uint32>>();
    let owners: uint32[] = [];
    for (const entry of families) {
        const primary = entry.value.primary;
        owners.push(entry.key);
        if (!varying.containsKey(primary)) {
            varying.set(primary, new Set<uint32>());
        }
        if (entry.key === primary) {
            continue;
        }
        const leader: borrow<TypeId[]> = families[primary].sources;
        for (let i: uint32 = 0; i < entry.value.names.len(); i += 1) {
            if (!leader[i].same(entry.value.sources[i])) {
                varying[primary].insert(i);
            }
        }
    }
    for (const owner of owners) {
        const positions = varying[families[owner].primary];
        for (let i: uint32 = 0; i < families[owner].names.len(); i += 1) {
            if (!positions.contains(i)) {
                families[owner].fixed.insert(i);
            }
        }
    }
}

export function nameStored(
    program: Program,
    naming: TypeNames,
    products: mut<Map<uint32, Product>>,
    used: mut<Set<string>>,
    style: boolean,
): void {
    let keys: uint32[] = [];
    for (const entry of products) {
        if (entry.value.storedIn.len() !== 0) {
            keys.push(entry.key);
        }
    }
    for (const key of keys) {
        const type = new Id<TypeRow>(key);
        const row = products[key].sources[0];
        const home = naming.home(row);
        if (home === null) {
            throw new Error("Missing row module for a stored application");
        }
        const alias = naming.applicationAlias(type, home);
        const stem = alias === null ? title(naming.plainType(row), style) + products[key].stem : title(alias, style);
        products[key].storageName = productName(stem, used);
        products[key].storageHome = home.position;
    }
}

export function qualifiedProduct(
    naming: TypeNames,
    type: TypeId,
    stems: Set<string>,
    used: Set<string>,
    style: boolean,
): string {
    let name = className(title(naming.type(type), style));
    const home = naming.home(type);
    if (home === null || (!stems.contains(name) && !used.contains(name))) {
        return name;
    }
    const path = naming.path(home).split("/");
    for (let end = path.len(); end !== 0; end -= 1) {
        const part = path[end - 1];
        if (part.isEmpty() || (end === 1 && part === "project")) {
            continue;
        }
        const word = identifierKey(className(title(part, style)));
        if (word === identifierKey(name)) {
            continue;
        }
        name = className(word + identifierKey(name));
        if (!stems.contains(name) && !used.contains(name)) {
            break;
        }
    }
    return name;
}

export function reservedProduct(name: string): boolean {
    return (
        name === "CompilerServices" ||
        name === "Start" ||
        name === "ExportCalls" ||
        name === "ProcessCells" ||
        name === "RawLayouts" ||
        name === "RawStorage" ||
        name === "RawAddress" ||
        name === "NativeSymbols" ||
        name === "Absent" ||
        name === "Payload" ||
        name === "Storage" ||
        name === "Fields"
    );
}

export function productName(name: string, taken: mut<Set<string>>): string {
    if (reservedProduct(name)) {
        taken.insert(name);
    }
    return distinct(className(name), taken);
}
