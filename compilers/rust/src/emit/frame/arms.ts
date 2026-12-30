import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { BindingRef } from "@core/bodies/structure";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "@platform/list";
import { ArmPath, type Component, Deref, FieldPath, Location, SavedIndex } from "@program/targets/control/events";
import type { Binding } from "../../tree/binding.js";
import { Address, Element, type Expression, Extract, Field, Load, Payload } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

const notEnded: uint32 = 0xffff_ffff;

// The relation of a use to a held arm.
const apart: uint32 = 0;
const below: uint32 = 1;
const conflicting: uint32 = 2;

type ArmStep = FieldPath | SavedIndex | ArmPath | Deref;

// The place of one arm: the last step selects it.
export class ArmPlace {
    readonly root: BindingRef;
    readonly path: List<ArmStep>;

    constructor(root: BindingRef, path: owned<List<ArmStep>>) {
        this.root = root;
        this.path = move(path);
    }
}

export class HeldPosition implements ImplicitlyCopyable {
    readonly statement: uint32;
    readonly serial: uint32;
    readonly arms: uint32;

    constructor(statement: uint32, serial: uint32, arms: uint32) {
        this.statement = statement;
        this.serial = serial;
        this.arms = arms;
    }
}

// A changing loan below an arm. While it lives, Rust lets nothing ask the union for its arm again. A later access below the
// same arm therefore goes through one loan of the whole arm. That loan stands before the first one, and only if it has a use.
class HeldArm {
    readonly place: ArmPlace;
    readonly name: Id<Binding>;
    // The row of the first loan that selects the arm, and a copy of it which stays when that row reads the name.
    readonly selected: Id<Expression>;
    readonly direct: Id<Expression>;
    readonly statement: uint32;
    readonly serial: uint32;
    // The number of arms in the path.
    readonly arms: uint32;
    uses: uint32;
    ended: uint32;
    // The end lies in a block that is closed. A second block at the same place, such as the other branch, does not see it.
    nested: boolean;

    constructor(
        place: owned<ArmPlace>,
        name: Id<Binding>,
        selected: Id<Expression>,
        direct: Id<Expression>,
        at: HeldPosition,
    ) {
        this.place = move(place);
        this.name = name;
        this.selected = selected;
        this.direct = direct;
        this.statement = at.statement;
        this.serial = at.serial;
        this.arms = at.arms;
        this.uses = 0;
        this.ended = notEnded;
        this.nested = false;
    }
}

class ArmUse implements ImplicitlyCopyable {
    readonly held: uint32;
    readonly selected: Id<Expression>;
    // Null once the use asks the union itself again.
    direct: Expression | null;
    readonly shared: boolean;

    constructor(held: uint32, selected: Id<Expression>, direct: Expression, shared: boolean) {
        this.held = held;
        this.selected = selected;
        this.direct = direct;
        this.shared = shared;
    }
}

export class ArmAccess implements ImplicitlyCopyable {
    // The number of statements before this use.
    readonly statement: uint32;
    // The use is a shared loan that can outlive the statement.
    readonly shared: boolean;

    constructor(statement: uint32, shared: boolean) {
        this.statement = statement;
        this.shared = shared;
    }
}

class LoopStart implements ImplicitlyCopyable {
    readonly statement: uint32;
    readonly use: uint32;

    constructor(statement: uint32, use: uint32) {
        this.statement = statement;
        this.use = use;
    }
}

function sameStep(left: ArmStep, right: Component): uint32 {
    if (is<FieldPath>(left) && is<FieldPath>(right)) {
        return left.index === right.index ? below : apart;
    }
    if (is<SavedIndex>(left) && is<SavedIndex>(right)) {
        const first = left.index;
        const second = right.index;
        if (is<BindingRef>(first)) {
            return is<BindingRef>(second) && first.position === second.position ? below : conflicting;
        }
        return is<BindingRef>(second) ? conflicting : first.same(second) ? below : apart;
    }
    if (is<ArmPath>(left) && is<ArmPath>(right)) {
        return left.type.same(right.type) ? below : conflicting;
    }
    return is<Deref>(left) && is<Deref>(right) ? below : conflicting;
}

function relation(held: ArmPlace, path: List<Component>): uint32 {
    for (let i: uint32 = 0; i < rowCount(held.path); i += 1) {
        if (i === rowCount(path)) {
            return conflicting;
        }
        const step = sameStep(rowAt(held.path, i), rowAt(path, i));
        if (step !== below) {
            return step;
        }
    }
    return below;
}

// The path up to the arm with this number. Null if a field that several arms share comes before it.
export function armPrefix(place: Location, arm: uint32): ArmPlace | null {
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return null;
    }
    let path = createList<ArmStep>();
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part: borrow<Component> = rowAt(place.path, i);
        if (is<FieldPath>(part)) {
            const step: ArmStep = part;
            appendRow(path, step);
        } else if (is<SavedIndex>(part)) {
            const step: ArmStep = part;
            appendRow(path, step);
        } else if (is<Deref>(part)) {
            const step: ArmStep = part;
            appendRow(path, step);
        } else if (is<ArmPath>(part)) {
            const step: ArmStep = part;
            appendRow(path, step);
            if (count === arm) {
                return new ArmPlace(root, move(path));
            }
            count += 1;
        } else {
            return null;
        }
    }
    return null;
}

function armCount(place: Location): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        if (is<ArmPath>(rowAt(place.path, i))) {
            count += 1;
        }
    }
    return count;
}

// The rows that select the arms of a place, the outermost first. Null where the value is not that place itself.
export function armRows(tree: Tree, place: Location, value: Id<Expression>): IdList<Expression> | null {
    let rows = new IdList<Expression>();
    let at = value;
    while (true) {
        const row = tree.expressions.at(at);
        if (is<Address>(row)) {
            at = row.place;
        } else if (is<Field>(row)) {
            at = row.object;
        } else if (is<Element>(row)) {
            at = row.list;
        } else if (is<Load>(row)) {
            at = row.pointer;
        } else if (is<Extract>(row) && !row.consume) {
            rows.append(at);
            at = row.value;
        } else if (is<Payload>(row)) {
            rows.append(at);
            at = row.owner;
        } else {
            break;
        }
    }
    if (rows.count() === 0 || rows.count() !== armCount(place)) {
        return null;
    }
    rows.reverse();
    return move(rows);
}

export class HeldArms {
    private held: List<HeldArm>;
    private uses: List<ArmUse>;
    private loops: List<LoopStart>;
    private blocks: Uint32Vector;
    private serial: uint32;

    constructor() {
        this.held = createList<HeldArm>();
        this.uses = createList<ArmUse>();
        this.loops = createList<LoopStart>();
        this.blocks = new Uint32Vector(notEnded);
        this.serial = 0;
    }

    count(): uint32 {
        return rowCount(this.held);
    }

    open(this: mut<HeldArms>, statement: uint32): void {
        this.blocks.append(statement);
    }

    // The names of a closed block are gone. An end inside of it counts from its own place in the outer block.
    close(this: mut<HeldArms>, statement: uint32): void {
        this.blocks.pop();
        while (rowCount(this.held) !== 0 && rowAt(this.held, rowCount(this.held) - 1).statement >= statement) {
            popRow(this.held);
        }
        for (let i: uint32 = 0; i < rowCount(this.held); i += 1) {
            const ended = rowAt(this.held, i).ended;
            if (ended !== notEnded && ended >= statement) {
                editRow(this.held, i).ended = statement;
                editRow(this.held, i).nested = true;
            }
        }
    }

    // The statements before a cut belong to another routine.
    clear(this: mut<HeldArms>): void {
        while (rowCount(this.held) !== 0) {
            popRow(this.held);
        }
        for (let i: uint32 = 0; i < this.blocks.count(); i += 1) {
            this.blocks.replace(i, 0);
        }
    }

    openLoop(this: mut<HeldArms>, statement: uint32): void {
        appendRow(this.loops, new LoopStart(statement, rowCount(this.uses)));
    }

    closeLoop(this: mut<HeldArms>): void {
        popRow(this.loops);
    }

    // The statement at this position lends an arm that nothing else needs.
    unused(statement: uint32): boolean {
        for (let i: uint32 = 0; i < rowCount(this.held); i += 1) {
            const row: borrow<HeldArm> = rowAt(this.held, i);
            if (row.statement === statement) {
                return row.uses === 0;
            }
        }
        return false;
    }

    // The position of the next loan, which selects this many arms.
    next(this: mut<HeldArms>, statement: uint32, arms: uint32): HeldPosition {
        this.serial += 1;
        return new HeldPosition(statement, this.serial, arms);
    }

    add(
        this: mut<HeldArms>,
        place: owned<ArmPlace>,
        name: Id<Binding>,
        selected: Id<Expression>,
        direct: Id<Expression>,
        at: HeldPosition,
    ): void {
        appendRow(this.held, new HeldArm(move(place), name, selected, direct, at));
    }

    // Nothing that a call returned lends from the arms which its arguments selected.
    release(this: mut<HeldArms>, from: uint32, statement: uint32): void {
        for (let i: uint32 = from; i < rowCount(this.held); i += 1) {
            editRow(this.held, i).ended = statement;
            editRow(this.held, i).nested = false;
        }
    }

    private active(index: uint32): boolean {
        const row: borrow<HeldArm> = rowAt(this.held, index);
        if (row.ended === notEnded) {
            return true;
        }
        if (!row.nested) {
            return false;
        }
        for (let i: uint32 = 0; i < this.blocks.count(); i += 1) {
            if (this.blocks.at(i) === row.ended) {
                return true;
            }
        }
        return false;
    }

    // A use of a whole binding conflicts with every held arm inside of it.
    reachWhole(this: mut<HeldArms>, tree: mut<Tree>, root: BindingRef, statement: uint32): void {
        for (let i: uint32 = 0; i < rowCount(this.held); i += 1) {
            if (this.active(i) && rowAt(this.held, i).place.root.position === root.position) {
                this.finish(tree, i, statement);
            }
        }
    }

    // Uses the innermost held arm for this place, and ends every held arm that the use conflicts with. The result is the number
    // of arms of the place that a held one covers.
    reach(
        this: mut<HeldArms>,
        tree: mut<Tree>,
        place: Location,
        rows: IdList<Expression> | null,
        at: ArmAccess,
    ): uint32 {
        let found: uint32 | null = null;
        let covered: uint32 = 0;
        const root = place.root;
        if (!is<BindingRef>(root)) {
            return 0;
        }
        for (let i: uint32 = 0; i < rowCount(this.held); i += 1) {
            if (!this.active(i)) {
                continue;
            }
            const row: borrow<HeldArm> = rowAt(this.held, i);
            if (row.place.root.position !== root.position) {
                continue;
            }
            const step = relation(row.place, place.path);
            if (step === below && rows !== null) {
                const arms = row.arms;
                if (arms > covered) {
                    found = i;
                    covered = arms;
                }
            } else if (step !== apart) {
                this.finish(tree, i, at.statement);
            }
        }
        if (found !== null && rows !== null) {
            this.take(tree, found, rows.at(covered - 1), at.shared);
        }
        return covered;
    }

    private take(this: mut<HeldArms>, tree: mut<Tree>, index: uint32, selected: Id<Expression>, shared: boolean): void {
        const row: borrow<HeldArm> = rowAt(this.held, index);
        const name = row.name;
        const first = row.selected;
        const serial = row.serial;
        if (row.uses === 0) {
            const whole = tree.read(name);
            tree.expressions.replace(first, new Load(whole, true));
        }
        const direct: Expression = tree.expressions.at(selected);
        appendRow(this.uses, new ArmUse(serial, selected, direct, shared));
        const other = tree.read(name);
        tree.expressions.replace(selected, new Load(other, true));
        editRow(this.held, index).uses += 1;
    }

    // Accesses of an enclosing loop would meet this use in the next round. No loan from before the loop can live there, so they
    // ask the union again. A shared loan can live on beside a reading use of the union, so it asks the union itself too.
    private finish(this: mut<HeldArms>, tree: mut<Tree>, index: uint32, statement: uint32): void {
        editRow(this.held, index).ended = statement;
        editRow(this.held, index).nested = false;
        const serial = rowAt(this.held, index).serial;
        const start = rowAt(this.held, index).statement;
        let from = rowCount(this.uses);
        for (let i: uint32 = 0; i < rowCount(this.loops); i += 1) {
            const loop = rowAt(this.loops, i);
            if (loop.statement > start) {
                from = loop.use;
                break;
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.uses); i += 1) {
            const use = rowAt(this.uses, i);
            if (use.held !== serial || use.direct === null || (i < from && !use.shared)) {
                continue;
            }
            tree.expressions.replace(use.selected, use.direct);
            editRow(this.uses, i).direct = null;
            editRow(this.held, index).uses -= 1;
        }
        const row: borrow<HeldArm> = rowAt(this.held, index);
        if (row.uses === 0) {
            const direct: Expression = tree.expressions.at(row.direct);
            tree.expressions.replace(row.selected, direct);
        }
    }
}
