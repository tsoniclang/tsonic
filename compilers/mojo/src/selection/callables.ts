import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { ClosureBuild, InterfaceBuild } from "@core/operations/build";
import { CallableConstant, type Constant, type ConstantId } from "@core/storage/constant";
import type {
    ClosureId,
    ClosureKey,
    DeliveryId,
    DeliveryKey,
    ExternalId,
    ExternalKey,
    InstanceId,
    InstanceKey,
} from "@core/storage/key";
import type { Verified } from "@core/bodies/verified";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { HostInstances } from "./kernels.js";
import type { OutputOrder } from "./exports.js";
import type { TypeId } from "@types/rows/type-rows";

// A function that a function value can be, or a class behind an interface.
export class Callable implements ImplicitlyCopyable {
    readonly target: ClosureId | InstanceId | DeliveryId | ExternalId;
    // The number that a value of the type stores for it.
    readonly number: uint32;

    constructor(target: ClosureId | InstanceId | DeliveryId | ExternalId, number: uint32) {
        this.target = target;
        this.number = number;
    }
}

// What the values of each function type and of each interface can be. Within one type the numbers begin with 0.
export class Callables {
    private rows: List<Callable>;
    // By type one more than its first and its last row, and by row one more than the next one of the same type.
    private heads: Uint32Vector;
    private ends: Uint32Vector;
    private rest: Uint32Vector;
    // By closure, by constant and by delivery one more than its row.
    private closures: Uint32Vector;
    private constants: Uint32Vector;
    private deliveries: Uint32Vector;
    // By delivery: one if a value of the interface owns the object.
    private owners: Uint32Vector;
    // Per interface. A positive number counts the concrete arms of a local read view.
    private readArms: Uint32Vector;

    constructor(program: Program, order: OutputOrder, bodies: BodyList) {
        this.rows = createList<Callable>();
        this.heads = zeros(program.types.count());
        this.ends = zeros(program.types.count());
        this.rest = new Uint32Vector(0xffff_ffff);
        this.closures = zeros(program.closures());
        this.constants = zeros(program.values());
        this.deliveries = zeros(program.deliveries());
        this.owners = zeros(program.deliveries());
        this.readArms = zeros(program.types.count());
        for (let position: uint32 = 0; position < order.bodies.count(); position += 1) {
            const code: borrow<Verified> = bodies.code(program, order.bodies.at(position));
            this.body(program, code);
        }
        // Each selected delivery contributes once, after all its builds have supplied their access.
        for (let position: uint32 = 0; position < program.deliveries(); position += 1) {
            if (this.deliveries.at(position) === 0) {
                continue;
            }
            const delivery = program.delivery(new Id<DeliveryKey>(position));
            const type = delivery.seen;
            const previous = this.readArms.at(type.position);
            if (previous === 0xffff_ffff) {
                continue;
            }
            let reads = this.owners.at(position) === 0 && !order.selection.outside.gives(type);
            for (let i: uint32 = 0; reads && i < delivery.functions.count; i += 1) {
                const id = program.at(delivery.functions, i);
                const signature = program.instance(id).signature;
                reads = program.input(program.at(signature.inputs, 0)).content.read();
            }
            this.readArms.replace(type.position, reads ? previous + 1 : 0xffff_ffff);
        }
        for (let position: uint32 = 0; position < program.values(); position += 1) {
            const constant = program.value(new Id<Constant>(position));
            if (!is<CallableConstant>(constant)) {
                continue;
            }
            const target = constant.target;
            if (
                is<Id<InstanceKey>>(target) &&
                !order.selection.index.body(bodies.instance(target)) &&
                !program.kernels.deviceOnly(target.position)
            ) {
                continue;
            }
            if (is<Id<ExternalKey>>(target) && !order.selection.index.external(target)) {
                continue;
            }
            this.add(constant.type, target);
            this.constants.replace(position, rowCount(this.rows));
        }
    }

    private body(this: mut<Callables>, program: Program, code: Verified): void {
        const rows: borrow<Body> = code.body;
        for (let point = code.nextReached(0); point !== null; point = code.nextReached(point.position + 1)) {
            const operation = rows.row(point).operation;
            if (is<ClosureBuild>(operation)) {
                this.add(rows.slot(operation.result).type, operation.body);
                this.closures.replace(operation.body.position, rowCount(this.rows));
            }
            if (!is<InterfaceBuild>(operation)) {
                continue;
            }
            const id = operation.delivery;
            if (operation.access.owned()) {
                this.owners.replace(id.position, 1);
            }
            if (this.deliveries.at(id.position) !== 0) {
                continue;
            }
            this.add(program.delivery(id).seen, id);
            this.deliveries.replace(id.position, rowCount(this.rows));
        }
    }

    private add(this: mut<Callables>, type: TypeId, target: ClosureId | InstanceId | DeliveryId | ExternalId): void {
        const last = this.ends.at(type.position);
        let number: uint32 = 0;
        if (last !== 0) {
            number = rowAt(this.rows, last - 1).number + 1;
        }
        appendRow(this.rows, new Callable(target, number));
        this.rest.append(0);
        const row = rowCount(this.rows);
        if (last === 0) {
            this.heads.replace(type.position, row);
        } else {
            this.rest.replace(last - 1, row);
        }
        this.ends.replace(type.position, row);
    }

    private number(row: uint32): uint32 {
        if (row === 0) {
            throw new Error("A function that was not found before");
        }
        return rowAt(this.rows, row - 1).number;
    }

    closure(id: ClosureId): uint32 {
        return this.number(this.closures.at(id.position));
    }
    constant(id: ConstantId): uint32 {
        return this.number(this.constants.at(id.position));
    }
    delivery(id: DeliveryId): uint32 {
        return this.number(this.deliveries.at(id.position));
    }
    receivers(type: TypeId): uint32 {
        const count = this.readArms.at(type.position);
        return count === 0xffff_ffff ? 0 : count;
    }

    owns(id: DeliveryId): boolean {
        return this.owners.at(id.position) !== 0;
    }

    // Dispatch omits device-only code. Release still needs the environments at their original numbers.
    called(program: Program, type: TypeId, hosts: HostInstances): List<Callable> {
        let result = createList<Callable>();
        for (let link = this.heads.at(type.position); link !== 0; link = this.rest.at(link - 1)) {
            const row = rowAt(this.rows, link - 1);
            const target = row.target;
            const body = is<Id<ClosureKey>>(target)
                ? program.instances() + target.position
                : is<Id<InstanceKey>>(target)
                  ? target.position
                  : null;
            if (body !== null && (program.kernels.deviceOnly(body) || hosts.at(body, 0) !== null)) {
                continue;
            }
            appendRow(result, row);
        }
        return move(result);
    }

    // The functions of a type, in the order of their numbers.
    of(type: TypeId): List<Callable> {
        let result = createList<Callable>();
        for (let link = this.heads.at(type.position); link !== 0; link = this.rest.at(link - 1)) {
            const row = rowAt(this.rows, link - 1);
            appendRow(result, row);
        }
        return move(result);
    }
}
