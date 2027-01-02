// A list T[N] that a function only reads is a ReadOnlySpan<T>, and a union that it only reads is a UnionLoan. Neither names
// the type that C# cannot write, so such an input adds no parameter to the function.
import { Id } from "@base/identity/id";
import { BindingRef, ExpressionRef, type Occurrence, Point } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import {
    AsyncSequence,
    type Binding,
    type Expression,
    Host,
    type SelectedBody,
    SequenceBody,
    type Storage,
    Task,
} from "@program/targets/control/bodies";
import { HeadSite, type Need, type Site } from "@program/targets/needs/need";
import type { Selection } from "@program/targets/publication/select";
import { kindArray, kindUnion } from "@types/domains/domains";

export class LentInputs {
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<Selection, selected>;
    // By declaration: one of its bodies. All of them have the same inputs.
    private readonly bodies: Map<uint32, uint32>;
    // By the serial of its bindings and expressions: the body that a site is in.
    private readonly owners: Map<uint32, uint32>;

    constructor(program: Program, selected: Selection) {
        this.program = program;
        this.selected = selected;
        let bodies = new Map<uint32, uint32>();
        let owners = new Map<uint32, uint32>();
        const list = new BodyList(program);
        for (let i: uint32 = 0; i < list.instances; i += 1) {
            const own = program.sourceOwner(new Id<InstanceKey>(i));
            if (own === null || !selected.facts.index.body(i)) {
                continue;
            }
            owners.set(selected.body(i, new Host()).owner.serial, i);
            if (!bodies.containsKey(own.position)) {
                bodies.set(own.position, i);
            }
        }
        this.bodies = move(bodies);
        this.owners = move(owners);
    }

    // Whether the function has the type only for values that it reads during the call.
    only(need: Need): boolean {
        const kind = this.program.types.kind(need.subject);
        const number = this.bodies.get(need.own.position);
        if (number === null || (!kind.same(kindArray) && !kind.same(kindUnion))) {
            return false;
        }
        const body = this.selected.body(number, new Host());
        if (waits(body)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(need.sites); i += 1) {
            const site = rowAt(need.sites, i);
            // An arrow has a path of its own, and what it captures is kept.
            if (site.path !== 0 || !this.lentAt(body, site)) {
                return false;
            }
        }
        return true;
    }

    private lentAt(body: SelectedBody, site: Site): boolean {
        const at = site.at;
        if (is<HeadSite>(at)) {
            const index = at.input;
            if (index === null || at.member !== null) {
                return false;
            }
            const receiver = body.signature.receiver;
            if (receiver !== null && index === 0) {
                return lent(body.binding(receiver));
            }
            const position: uint32 = receiver === null ? index : index - 1;
            return lent(body.binding(rowAt(body.signature.parameters, position)));
        }
        if (is<BindingRef>(at)) {
            const number = this.owners.get(at.owner.serial);
            return number !== null && lent(this.selected.body(number, new Host()).binding(at));
        }
        const node: borrow<Occurrence | null> = is<Point>(at) ? at.node : null;
        if (!is<ExpressionRef>(node)) {
            return false;
        }
        const number = this.owners.get(node.owner.serial);
        if (number === null) {
            return false;
        }
        const row: borrow<Expression> = this.selected.body(number, new Host()).expression(node);
        return row.place !== null && !row.copied;
    }
}

function waits(body: SelectedBody): boolean {
    return is<SequenceBody | AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
}

function lent(row: Binding): boolean {
    const storage: borrow<Storage> = row.storage;
    return (
        row.mode.read() &&
        !storage.captured &&
        !storage.suspended &&
        !storage.escapes &&
        !storage.storedLoan &&
        !storage.interfaceLoan &&
        !storage.requiresBacking
    );
}
