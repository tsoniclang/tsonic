import { Arena } from "../base/arena.js";
import { PairIndex } from "../base/pair-index.js";
import { Id } from "../base/id.js";
import { Components } from "../types/properties.js";
import type { TypeId } from "../types/type-rows.js";
import { Table } from "../base/table.js";
import type { ChangedElement, Constant } from "../core/constant.js";
import type { Delivery } from "../core/delivery.js";
import type { Closure, Instance } from "../core/function.js";
import type { ClassLayout, Cleanup, CleanupPart, Field } from "../core/layout.js";
import type { Input } from "../core/signature.js";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceId, InstanceKey, ModuleConstantKey } from "../core/key.js";
import { Pool } from "../core/pool.js";
import { type Origin, roleClosing } from "../core/origin.js";
import { move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import type { ModuleKey } from "../source/project.js";
import type { Node } from "../syntax/node.js";
import type { Types } from "../types/formation.js";
import { type Entry, type External, type Module, type ModuleConstant, Site } from "./boundary.js";

class MethodEffects implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly sendable: boolean;
    readonly shareable: boolean;

    constructor(type: TypeId, sendable: boolean, shareable: boolean) {
        this.type = type;
        this.sendable = sendable;
        this.shareable = shareable;
    }
}

// The rows of a program while it is put together. All lists have the order of the sources.
export class ProgramRows {
    modules: Table<ModuleKey, Module>;
    instances: Table<InstanceKey, Instance>;
    closures: Table<ClosureKey, Closure>;
    deliveries: Table<DeliveryKey, Delivery>;
    externals: Table<ExternalKey, External>;
    moduleConstants: Table<ModuleConstantKey, ModuleConstant>;
    constants: Arena<Constant>;
    changes: Arena<ChangedElement>;
    classes: Arena<ClassLayout>;
    cleanups: Arena<Cleanup>;
    fields: Arena<Field>;
    parts: Arena<CleanupPart>;
    inputs: Arena<Input>;
    entries: Arena<Entry>;
    pool: Pool;
    private effects: Arena<MethodEffects>;
    private classOf: PairIndex;
    private cleanupOf: PairIndex;

    constructor() {
        this.modules = new Table<ModuleKey, Module>();
        this.instances = new Table<InstanceKey, Instance>();
        this.closures = new Table<ClosureKey, Closure>();
        this.deliveries = new Table<DeliveryKey, Delivery>();
        this.externals = new Table<ExternalKey, External>();
        this.moduleConstants = new Table<ModuleConstantKey, ModuleConstant>();
        this.constants = new Arena<Constant>();
        this.changes = new Arena<ChangedElement>();
        this.classes = new Arena<ClassLayout>();
        this.cleanups = new Arena<Cleanup>();
        this.fields = new Arena<Field>();
        this.parts = new Arena<CleanupPart>();
        this.inputs = new Arena<Input>();
        this.entries = new Arena<Entry>();
        this.pool = new Pool();
        this.effects = new Arena<MethodEffects>();
        this.classOf = new PairIndex();
        this.cleanupOf = new PairIndex();
    }

    restrictMethods(this: mut<ProgramRows>, type: TypeId, sendable: boolean, shareable: boolean): void {
        this.effects.add(new MethodEffects(type, sendable, shareable));
    }

    publish(types: mut<Types>): void {
        let components = new Components(types.count());
        for (let i: uint32 = 0; i < this.classes.count(); i += 1) {
            const layout = this.classes.at(new Id<ClassLayout>(i));
            const cleanup = this.cleanup(layout.type);
            components.declare(layout.type, layout.reference, cleanup !== null && cleanup.hook !== null);
            for (let slot: uint32 = 0; slot < layout.fields.count; slot += 1) {
                const field = this.fields.at(this.pool.at(layout.fields, slot));
                components.field(layout.type, field.type, field.content);
            }
        }
        for (let i: uint32 = 0; i < this.effects.count(); i += 1) {
            const effect = this.effects.at(new Id<MethodEffects>(i));
            components.restrict(effect.type, effect.sendable, effect.shareable);
        }
        types.publish(components);
    }

    addClass(this: mut<ProgramRows>, layout: ClassLayout): void {
        this.classOf.insert(layout.type.position, 0, this.classes.add(layout).position);
    }

    addCleanup(this: mut<ProgramRows>, cleanup: Cleanup): void {
        this.cleanupOf.insert(cleanup.type.position, 0, this.cleanups.add(cleanup).position);
    }

    classLayout(type: TypeId): ClassLayout | null {
        const position = this.classOf.lookup(type.position, 0);
        return position === null ? null : this.classes.at(new Id<ClassLayout>(position));
    }

    cleanup(type: TypeId): Cleanup | null {
        const position = this.cleanupOf.lookup(type.position, 0);
        return position === null ? null : this.cleanups.at(new Id<Cleanup>(position));
    }
}

// Everything that a backend reads. Nothing changes after it was made.
export class Program {
    readonly types: Types;
    readonly rows: ProgramRows;
    private readonly sites: Table<Node, Site>;
    // The function that runs, or null for a library.
    readonly main: InstanceId | null;

    constructor(types: owned<Types>, rows: owned<ProgramRows>, sites: owned<Table<Node, Site>>, main: InstanceId | null) {
        let completed = move(types);
        rows.publish(completed);
        this.types = move(completed);
        this.rows = move(rows);
        this.sites = move(sites);
        this.main = main;
    }

    site(origin: Origin): Site {
        const site = this.sites.at(origin.node);
        if (origin.role.same(roleClosing)) return new Site(site.module, site.end - 1, site.end);
        return site;
    }
}
