import { Graph } from "@base/order/graph";
import type { Dispatch } from "@program/targets/selection/dispatch";
import type { Facts } from "@program/targets/selection/facts";
import type { Shapes } from "./model/shape.js";
import type { Releasing } from "@program/targets/releasing";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { AggregateConstant, CallableConstant, type Constant } from "@core/storage/constant";
import type { DeliveryId, DeliveryKey, InstanceId, InstanceKey } from "@core/storage/key";
import { directArgument, takesPlace, returnsPlace } from "./loans/forms.js";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { ConstructorBody, Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import { numberedName } from "@base/text/digits";
import { TextIndex } from "@base/text/text-index";

function reserved(name: string): boolean {
    return (
        name === "then" ||
        name === "constructor" ||
        name === "__proto__" ||
        name === "prototype" ||
        name === "release" ||
        name === "step" ||
        name === "toString" ||
        name === "valueOf" ||
        name === "toJSON" ||
        name === "toLocaleString" ||
        name === "hasOwnProperty" ||
        name === "isPrototypeOf" ||
        name === "propertyIsEnumerable" ||
        name === "__defineGetter__" ||
        name === "__defineSetter__" ||
        name === "__lookupGetter__" ||
        name === "__lookupSetter__"
    );
}

// A delivery can omit its wrapper only if no slot needs to adapt an
// address. The receiver types differ by construction. Other types agree.
function compatible(program: Program, facts: Facts, releasing: Releasing, id: DeliveryId, seen: TypeId): boolean {
    const row = program.delivery(id);
    if (
        facts.outside.crosses(seen) ||
        facts.outside.crosses(row.concrete) ||
        releasing.has(seen) ||
        releasing.has(row.concrete)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < row.functions.count; i += 1) {
        const slot = program.requirement(program.requirementAt(seen, i)).signature;
        const body = program.instance(program.at(row.functions, i)).signature;
        if (
            !body.receiver ||
            body.inputs.count === 0 ||
            slot.inputs.count !== body.inputs.count ||
            !slot.result.same(body.result) ||
            !slot.content.same(body.content) ||
            returnsPlace(program, slot) ||
            takesPlace(program, slot, 0) ||
            takesPlace(program, body, 0)
        ) {
            return false;
        }
        for (let j: uint32 = 0; j < slot.inputs.count; j += 1) {
            const need = program.input(program.at(slot.inputs, j));
            const input = program.input(program.at(body.inputs, j));
            if (!need.content.same(input.content)) {
                return false;
            }
            if (j === 0) {
                if (!input.content.read() || !input.type.same(row.concrete) || !need.type.same(seen)) {
                    return false;
                }
            } else if (!input.type.same(need.type)) {
                return false;
            }
        }
    }
    return true;
}

// A class binding is its selected constructor. Lists of methods are private to
// that binding. A callable, hook or adapter that needs a free function keeps it.
export class Classes {
    private views: Uint32Vector;
    private constructors: Uint32Vector;
    private heads: Uint32Vector;
    private next: Uint32Vector;
    private methodNames: Uint32Vector;
    private words: TextIndex;

    constructor(program: Program, selection: Selection, shapes: Shapes, releasing: Releasing) {
        const selected: borrow<Facts> = selection.facts;
        const count = program.instances();
        this.views = zeros(program.types.count());
        this.constructors = zeros(program.types.count());
        this.heads = zeros(program.types.count());
        this.next = zeros(count);
        this.methodNames = zeros(count);
        this.words = new TextIndex(0xffff_ffff);
        let plain = zeros(program.types.count());
        let free = zeros(count);
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const demand = rowAt(selected.demand, i);
            const subject = demand.subject;
            if (demand.reason === "Link" && is<Id<InstanceKey>>(subject)) {
                free.replace(subject.position, 1);
            }
        }
        for (let i: uint32 = 0; i < program.values(); i += 1) {
            const id = new Id<Constant>(i);
            if (!selected.index.constant(id)) {
                continue;
            }
            const value = program.value(id);
            if (is<AggregateConstant>(value)) {
                plain.replace(value.type.position, 1);
            }
            if (is<CallableConstant>(value) && is<Id<InstanceKey>>(value.target)) {
                free.replace(value.target.position, 1);
            }
        }
        // One binding shared by distinct interfaces must remain usable
        // by either table, independently of the other contract.
        let delivered = zeros(count);
        for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            if (!selected.index.delivery(id)) {
                continue;
            }
            const delivery = program.delivery(id);
            for (let j: uint32 = 0; j < delivery.functions.count; j += 1) {
                const method = program.at(delivery.functions, j).position;
                if (delivered.at(method) !== 0) {
                    free.replace(method, 1);
                }
                delivered.replace(method, 1);
            }
        }
        this.chooseConstructors(program, selection, plain);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (!selected.index.body(i) || free.at(i) !== 0) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const row = program.instance(id);
            const owner = row.application.owner;
            if (owner === null) {
                continue;
            }
            if (!row.signature.receiver || selected.index.entry(id) || reserved(row.name)) {
                continue;
            }
            const made = this.maker(owner);
            if (made === null || !program.instance(made).module.same(row.module)) {
                continue;
            }
            const input = program.input(program.at(row.signature.inputs, 0));
            if (
                !input.type.same(owner) ||
                input.content.owned() ||
                (selected.indirectCaller(i) && delivered.at(i) === 0)
            ) {
                continue;
            }
            if (input.content.mutable() && !directArgument(shapes, selection, id, 0)) {
                continue;
            }
            this.add(program, owner, id);
        }
        for (let i: uint32 = 0; i < this.heads.count(); i += 1) {
            const first = this.heads.at(i);
            if (first !== 0) {
                this.nameMethods(program, selected, first);
            }
        }
        this.chooseViews(program, selected, releasing);
    }

    private chooseConstructors(
        this: mut<Classes>,
        program: Program,
        selection: Selection,
        plain: mut<Uint32Vector>,
    ): void {
        const selected: borrow<Facts> = selection.facts;
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!selected.index.body(i)) {
                continue;
            }
            const body = selection.body(i, new Host());
            if (is<ConstructorBody>(body.form)) {
                const type = body.signature.result.type;
                if (this.constructors.at(type.position) !== 0 || program.copies(type)) {
                    plain.replace(type.position, 1);
                    continue;
                }
                const shown = program.classLayout(type);
                if (shown === null || shown.form.category !== null || selected.outside.crosses(type)) {
                    continue;
                }
                const fields = program.fieldsOf(type);
                if (fields === null) {
                    continue;
                }
                for (let k: uint32 = 0; k < fields.count; k += 1) {
                    if (program.field(program.at(fields, k)).name === "constructor") {
                        plain.replace(type.position, 1);
                    }
                }
                this.constructors.replace(type.position, i + 1);
            }
        }
        for (let i: uint32 = 0; i < plain.count(); i += 1) {
            if (plain.at(i) !== 0) {
                this.constructors.replace(i, 0);
            }
        }
    }

    private agree(program: Program, left: DeliveryId, right: DeliveryId): boolean {
        const a = program.delivery(left).functions;
        const b = program.delivery(right).functions;
        if (a.count !== b.count) {
            return false;
        }
        for (let i: uint32 = 0; i < a.count; i += 1) {
            const one = program.at(a, i);
            const two = program.at(b, i);
            if (!this.method(one.position) || !this.method(two.position) || this.name(one) !== this.name(two)) {
                return false;
            }
        }
        return true;
    }

    private chooseViews(this: mut<Classes>, program: Program, facts: Facts, releasing: Releasing): void {
        const dispatch: borrow<Dispatch> = facts.dispatch;
        let table = zeros(program.types.count());
        for (let i: uint32 = 0; i < dispatch.deliveryCount(); i += 1) {
            const id = dispatch.deliveryId(i);
            const type = dispatch.deliveryType(i);
            const first = this.direct(type);
            if (
                !compatible(program, facts, releasing, id, type) ||
                (first !== null && !this.agree(program, first, id))
            ) {
                table.replace(type.position, 1);
            } else if (first === null) {
                this.views.replace(type.position, id.position + 1);
            }
        }
        // A conversion passes the same receiver. Representation constraints
        // therefore travel in both directions, unlike supplier reachability.
        if (dispatch.interfaceCount() !== 0) {
            let shared = new Graph(program.types.count());
            for (let i: uint32 = 0; i < dispatch.interfaceCount(); i += 1) {
                const from = dispatch.interfaceSupplier(i).position;
                const to = dispatch.interfaceSeen(i).position;
                shared.connect(from, to);
                shared.connect(to, from);
                if (this.views.at(from) === 0 || this.views.at(to) === 0) {
                    table.replace(from, 1);
                }
            }
            shared.spread(table);
        }
        for (let i: uint32 = 0; i < dispatch.deliveryCount(); i += 1) {
            const type = dispatch.deliveryType(i);
            if (table.at(type.position) === 0) {
                continue;
            }
            this.views.replace(type.position, 0);
            const row = program.delivery(dispatch.deliveryId(i));
            for (let j: uint32 = 0; j < row.functions.count; j += 1) {
                this.methodNames.replace(program.at(row.functions, j).position, 0);
            }
        }
        // Only bindings still represented by native methods belong to a class.
        for (let i: uint32 = 0; i < this.heads.count(); i += 1) {
            let previous: uint32 = 0;
            let cursor = this.heads.at(i);
            while (cursor !== 0) {
                const next = this.after(cursor);
                if (this.method(cursor - 1)) {
                    previous = cursor;
                } else if (previous === 0) {
                    this.heads.replace(i, next);
                } else {
                    this.next.replace(previous - 1, next);
                }
                cursor = next;
            }
        }
    }

    direct(type: TypeId): DeliveryId | null {
        const first = this.views.at(type.position);
        return first === 0 ? null : new Id<DeliveryKey>(first - 1);
    }

    maker(type: TypeId): InstanceId | null {
        const code = this.constructors.at(type.position);
        return code === 0 ? null : new Id<InstanceKey>(code - 1);
    }

    constructs(program: Program, id: InstanceId): boolean {
        const row = program.instance(id);
        return this.constructors.at(row.signature.result.position) === id.position + 1;
    }

    first(type: TypeId): uint32 {
        return this.heads.at(type.position);
    }
    after(cursor: uint32): uint32 {
        return this.next.at(cursor - 1);
    }
    method(body: uint32): boolean {
        return body < this.methodNames.count() && this.methodNames.at(body) !== 0;
    }

    name(id: InstanceId): string {
        return this.words.key(this.methodNames.at(id.position) - 1);
    }

    private nameMethods(this: mut<Classes>, program: Program, facts: Facts, first: uint32): void {
        const owner = program.instance(new Id<InstanceKey>(first - 1)).application.owner;
        if (owner === null) {
            throw new Error("A method without an owner");
        }
        const row = program.classLayout(owner);
        if (row === null) {
            throw new Error("A method without a class");
        }
        let used = new TextIndex(0xffff_ffff);
        let repeated = new TextIndex(0xffff_ffff);
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            used.intern(program.field(program.at(row.fields, i)).name);
        }
        for (let cursor = first; cursor !== 0; cursor = this.after(cursor)) {
            const name = program.instance(new Id<InstanceKey>(cursor - 1)).name;
            if (used.lookup(name) !== null) {
                repeated.intern(name);
            }
            used.intern(name);
        }
        for (let cursor = first; cursor !== 0; cursor = this.after(cursor)) {
            const id = new Id<InstanceKey>(cursor - 1);
            let name = program.instance(id).name;
            if (repeated.lookup(name) !== null) {
                const stem = facts.names.instance(id);
                name = stem;
                let suffix: uint32 = 2;
                while (reserved(name) || used.lookup(name) !== null) {
                    name = numberedName(stem, suffix);
                    suffix += 1;
                }
                used.intern(name);
            }
            const word = this.words.intern(name);
            if (word === null) {
                throw new Error("Too many method names");
            }
            this.methodNames.replace(id.position, word + 1);
        }
    }

    private add(this: mut<Classes>, program: Program, owner: TypeId, id: InstanceId): void {
        const row = program.classLayout(owner);
        if (row === null) {
            return;
        }
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            if (program.field(program.at(row.fields, i)).content.mutable()) {
                return;
            }
        }
        this.next.replace(id.position, this.heads.at(owner.position));
        this.heads.replace(owner.position, id.position + 1);
    }
}
