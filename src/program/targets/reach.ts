import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild, InterfaceBuild } from "../../core/operations/build.js";
import { BuiltInTarget, Call, openTarget } from "../../core/operations/call.js";
import { AggregateConstant, CallableConstant, FilledConstant, type Constant, type ConstantId } from "../../core/storage/constant.js";
import { Yield } from "../../core/operations/control.js";
import type { DeliveryId, ExternalId, ExternalKey, InstanceId, InstanceKey, ModuleConstantId, ModuleConstantKey } from "../../core/storage/key.js";
import { partType } from "../../core/storage/layout.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { Origin } from "../../core/storage/origin.js";
import { Release, type ReleaseStep } from "../../core/bodies/release.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { appendRow, createList, editRow, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { ModuleId, ModuleKey } from "../../source/project.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { BodyList } from "../rows/body-list.js";
import type { Entry } from "../rows/boundary.js";
import { Operands } from "../rows/operands.js";
import { releasedElement } from "../types/type-contents.js";
import { written } from "../rows/order.js";
import type { Program } from "../rows/program.js";

// What the functions need that an output offers, directly or through other functions. The caller names these functions, for
// example a part of `ProgramRows.entries`, or `main`.
export class Reach {
    // By function and by module constant: is it used, and is it used in a module other than its own.
    instances: Uint32Vector;
    linkedInstances: Uint32Vector;
    constants: Uint32Vector;
    linkedConstants: Uint32Vector;
    // In the order of the first use, with the operation that uses each.
    externals: IdList<ExternalKey>;
    origins: List<Origin>;
    private knownExternals: Uint32Vector;
    // Bodies in the order in which they were found, by their number in `BodyList`, with the module that their code is in.
    bodies: Uint32Vector;
    homes: IdList<ModuleKey>;
    // By module: types that it releases, and constants that it builds.
    private released: PairIndex;
    private built: PairIndex;
    private operands: Operands;

    constructor(program: Program, entries: List<Entry>) {
        this.instances = zeros(program.rows.instances.count());
        this.linkedInstances = zeros(program.rows.instances.count());
        this.constants = zeros(program.rows.moduleConstants.count());
        this.linkedConstants = zeros(program.rows.moduleConstants.count());
        this.externals = new IdList<ExternalKey>();
        this.origins = createList<Origin>();
        this.knownExternals = zeros(program.rows.externals.count());
        this.bodies = new Uint32Vector(0xffff_ffff);
        this.homes = new IdList<ModuleKey>();
        this.released = new PairIndex();
        this.built = new PairIndex();
        this.operands = new Operands();
        for (let position: uint32 = 0; position < rowCount(entries); position += 1) {
            const row = rowAt(entries, position);
            this.instance(program, row.root, row.instance);
        }
        // The outside caller can release what it receives from this export.
        for (let position: uint32 = 0; position < rowCount(entries); position += 1) {
            const row = rowAt(entries, position);
            const signature = program.rows.instances.at(row.instance).signature;
            if (signature.content.owned()) this.release(program, row.root, signature.result);
        }
        const bodies = new BodyList(program);
        for (let position: uint32 = 0; position < this.bodies.count(); position += 1) {
            const body = this.bodies.at(position);
            const home = this.homes.at(position);
            this.body(program, bodies, home, body);
        }
    }

    private instance(this: mut<Reach>, program: Program, from: ModuleId, id: InstanceId): void {
        const home = program.rows.instances.at(id).module;
        if (!home.same(from)) this.linkedInstances.replace(id.position, 1);
        if (this.instances.at(id.position) !== 0) return;
        this.instances.replace(id.position, 1);
        this.bodies.append(id.position);
        this.homes.append(home);
    }

    private external(this: mut<Reach>, id: ExternalId, origin: Origin): void {
        if (this.knownExternals.at(id.position) !== 0) return;
        this.knownExternals.replace(id.position, 1);
        this.externals.append(id);
        appendRow(this.origins, origin);
    }

    // The module of the constant builds it once, or every module that uses it builds its own.
    private global(this: mut<Reach>, program: Program, from: ModuleId, id: ModuleConstantId, origin: Origin): void {
        const row = program.rows.moduleConstants.at(id);
        this.constants.replace(id.position, 1);
        if (!row.module.same(from)) this.linkedConstants.replace(id.position, 1);
        this.constant(program, from, row.value, origin);
        this.constant(program, row.module, row.value, origin);
    }

    // Everything inside the constant, in its order.
    private constant(this: mut<Reach>, program: Program, from: ModuleId, id: ConstantId, origin: Origin): void {
        let open = new IdList<Constant>();
        open.append(id);
        while (open.count() !== 0) {
            const next = open.pop();
            if (this.built.insert(from.position, next.position, 0) !== null) continue;
            const row = program.rows.constants.at(next);
            if (is<CallableConstant>(row)) {
                const target = row.target;
                if (is<Id<InstanceKey>>(target)) {
                    if (!program.kernels.deviceOnly(target.position)) this.instance(program, from, target);
                } else this.external(target, origin);
            } else if (is<AggregateConstant>(row)) {
                const components = row.components;
                for (let position = components.count; position > 0; position -= 1) open.append(program.rows.pool.at(components, position - 1));
            } else if (is<FilledConstant>(row)) {
                const changes = row.changes;
                for (let position = changes.count; position > 0; position -= 1) {
                    open.append(program.rows.changes.at(program.rows.pool.at(changes, position - 1)).value);
                }
            }
        }
    }

    // The hooks of the type and of everything inside it.
    private release(this: mut<Reach>, program: Program, from: ModuleId, type: TypeId): void {
        let open = new IdList<TypeRow>();
        open.append(type);
        while (open.count() !== 0) {
            const next = open.pop();
            if (this.released.insert(from.position, next.position, 0) !== null) continue;
            const cleanup = program.rows.cleanup(next);
            if (cleanup === null) continue;
            const hook = cleanup.hook;
            if (hook !== null) this.instance(program, from, hook);
            for (let position = cleanup.parts.count; position > 0; position -= 1) {
                open.append(partType(program.rows.parts.at(program.rows.pool.at(cleanup.parts, position - 1))));
            }
        }
    }

    private body(this: mut<Reach>, program: Program, bodies: BodyList, from: ModuleId, body: uint32): void {
        const code = bodies.code(program, body);
        const rows: borrow<BodyRows> = code.body.rows;
        const order = written(rows, code.body.root);
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const id = order.at(position);
            if (code.reached(id)) this.operation(program, rows, from, rows.operations.at(id));
        }
        this.releases(program, from, code);
        const form = bodies.form(program, body);
        if (form.waits && !form.yields) this.outcome(program, from, code);
        if (form.waits && form.yields) this.items(program, from, code);
    }

    private releases(this: mut<Reach>, program: Program, from: ModuleId, code: Verified): void {
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) {
            const step = code.facts.releases.at(new Id<ReleaseStep>(position));
            if (is<Release>(step) && !step.plain) this.release(program, from, step.type);
        }
    }

    // A task releases a result that nobody received.
    private outcome(this: mut<Reach>, program: Program, from: ModuleId, code: Verified): void {
        const result = code.body.result;
        if (result !== null && result.content.owned()) this.release(program, from, result.type);
    }

    // An asynchronous sequence releases an item that nobody took.
    private items(this: mut<Reach>, program: Program, from: ModuleId, code: Verified): void {
        const rows: borrow<BodyRows> = code.body.rows;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = rows.operations.at(id).operation;
            const value = is<Yield>(operation) ? operation.value : null;
            if (is<Id<Slot>>(value)) this.release(program, from, rows.slots.at(value).type);
        }
    }

    private operation(this: mut<Reach>, program: Program, rows: BodyRows, from: ModuleId, row: OperationRow): void {
        const operation = row.operation;
        if (is<Call>(operation)) {
            const target = operation.target;
            if (is<Id<InstanceKey>>(target)) this.instance(program, from, target);
            else if (is<Id<ExternalKey>>(target)) this.external(target, row.origin);
            else if (is<BuiltInTarget>(target)) {
                const element = releasedElement(program.types, operation);
                if (element !== null) this.release(program, from, element);
            }
            else if (openTarget(target) !== null) throw new Error("An open call in a program");
        } else if (is<ClosureBuild>(operation)) this.closure(program, rows, from, operation);
        else if (is<InterfaceBuild>(operation)) this.delivery(program, from, operation.delivery);
        this.operands.read(rows, operation);
        for (let position: uint32 = 0; position < this.operands.values.count(); position += 1) {
            const value = this.operands.values.at(position);
            this.constant(program, from, value, row.origin);
        }
        for (let position: uint32 = 0; position < this.operands.globals.count(); position += 1) {
            const global = this.operands.globals.at(position);
            this.global(program, from, global, row.origin);
        }
    }

    // The function is written where it is built. It releases what it owns.
    private closure(this: mut<Reach>, program: Program, rows: BodyRows, from: ModuleId, build: ClosureBuild): void {
        const body = program.rows.instances.count() + build.body.position;
        if (!program.kernels.deviceOnly(body)) {
            this.bodies.append(body);
            this.homes.append(from);
        }
        for (let position: uint32 = 0; position < build.captures.count; position += 1) {
            const value = rows.captures.at(rows.pool.at(build.captures, position)).value;
            const slot = rows.slots.at(value);
            if (slot.content.owned()) this.release(program, from, slot.type);
        }
    }

    // The table of a class that is seen through an interface has its functions and its release.
    private delivery(this: mut<Reach>, program: Program, from: ModuleId, id: DeliveryId): void {
        const row = program.rows.deliveries.at(id);
        for (let position: uint32 = 0; position < row.functions.count; position += 1) {
            this.instance(program, from, program.rows.pool.at(row.functions, position));
        }
        this.release(program, from, row.concrete);
    }
}

// A target takes these lists into its output file. A constructor is still a function here.
export class ModuleMembers {
    functions: IdList<InstanceKey>;
    constants: IdList<ModuleConstantKey>;

    constructor() {
        this.functions = new IdList<InstanceKey>();
        this.constants = new IdList<ModuleConstantKey>();
    }
}

// Only targets that emit by module need the grouping. A missing row means no output.
export class ReachedModules {
    private rows: List<ModuleMembers | null>;

    constructor(program: Program, reach: Reach) {
        this.rows = createList<ModuleMembers | null>();
        for (let i: uint32 = 0; i < program.rows.modules.count(); i += 1) appendRow<ModuleMembers | null>(this.rows, null);
        for (let i: uint32 = 0; i < reach.instances.count(); i += 1) {
            if (reach.instances.at(i) === 0) continue;
            const id = new Id<InstanceKey>(i);
            this.include(program.rows.instances.at(id).module).functions.append(id);
        }
        for (let i: uint32 = 0; i < reach.constants.count(); i += 1) {
            if (reach.constants.at(i) === 0) continue;
            const id = new Id<ModuleConstantKey>(i);
            this.include(program.rows.moduleConstants.at(id).module).constants.append(id);
        }
    }

    has(position: uint32): boolean { return rowAt(this.rows, position) !== null; }

    include(this: mut<ReachedModules>, module: ModuleId): mut<ModuleMembers, this> {
        const position = module.position;
        if (!this.has(position)) exchangeRow<ModuleMembers | null>(this.rows, position, new ModuleMembers());
        let members: mut<ModuleMembers | null> = editRow(this.rows, position);
        if (members === null) throw new Error("Missing group after inclusion");
        return members;
    }

    take(this: mut<ReachedModules>, position: uint32): ModuleMembers | null {
        return exchangeRow<ModuleMembers | null>(this.rows, position, null);
    }
}
