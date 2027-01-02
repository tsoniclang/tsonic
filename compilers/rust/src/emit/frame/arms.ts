import { referenceHome } from "./bindings.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { BindingRef } from "@core/bodies/structure";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "@platform/core";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "@platform/list";
import {
    ArmPath,
    type Component,
    Deref,
    FieldPath,
    Location,
    SavedIndex,
    SymbolicLiteral,
} from "@program/targets/control/events";
import type { Binding } from "../../tree/binding.js";
import { Address, Element, type Expression, Extract, Field, Load, Payload } from "../../tree/expression.js";
import { HeldMatch, HeldPart } from "../../tree/statement.js";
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

// One match that gives each part of an arm that is used below it a loan of its own. While a changing loan below an arm lives,
// Rust lets nothing ask the union for its arm again. The match stands before the first changing loan, and only if a second use
// needs it.
class HeldArm {
    readonly place: ArmPlace;
    readonly match: Id<HeldMatch>;
    readonly statement: uint32;
    readonly serial: uint32;
    // The number of arms in the path.
    readonly arms: uint32;
    // The first of its uses.
    readonly first: uint32;
    ended: uint32;
    // The end lies in a block that is closed. A second block at the same place, such as the other branch, does not see it.
    nested: boolean;

    constructor(place: owned<ArmPlace>, match: Id<HeldMatch>, statement: uint32, serial: uint32, first: uint32) {
        this.arms = armsOf(place.path);
        this.place = move(place);
        this.match = match;
        this.statement = statement;
        this.serial = serial;
        this.first = first;
        this.ended = notEnded;
        this.nested = false;
    }
}

function armsOf(path: List<ArmStep>): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(path); i += 1) {
        if (is<ArmPath>(rowAt(path, i))) {
            count += 1;
        }
    }
    return count;
}

// The fields directly below the arm that lead to the place, and the rows that select the arm and those fields.
class ArmUse implements ImplicitlyCopyable {
    readonly held: uint32;
    readonly fields: uint32;
    readonly count: uint32;
    // Nothing follows the fields.
    readonly complete: boolean;
    readonly rows: uint32;
    // The fields that a pattern can name.
    readonly depth: uint32;
    readonly changes: boolean;
    // The use asks the union itself again.
    dropped: boolean;

    constructor(held: uint32, fields: FieldRun, rows: uint32, depth: uint32, changes: boolean) {
        this.held = held;
        this.fields = fields.first;
        this.count = fields.count;
        this.complete = fields.complete;
        this.rows = rows;
        this.depth = depth;
        this.changes = changes;
        this.dropped = false;
    }
}

class FieldRun implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly complete: boolean;

    constructor(first: uint32, count: uint32, complete: boolean) {
        this.first = first;
        this.count = count;
        this.complete = complete;
    }
}

// A part that gets its own loan: the first fields of one use. No other part contains it.
class ArmPart implements ImplicitlyCopyable {
    readonly use: ArmUse;
    changes: boolean;
    // A later use contains this part.
    contained: boolean;
    name: Id<Binding> | null;

    constructor(use: ArmUse) {
        this.use = use;
        this.changes = use.changes;
        this.contained = false;
        this.name = null;
    }
}

export class ArmAccess implements ImplicitlyCopyable {
    // The number of statements before this use.
    readonly statement: uint32;
    // The row of the used place.
    readonly value: Id<Expression> | null;
    readonly changes: boolean;

    constructor(statement: uint32, value: Id<Expression> | null, changes: boolean) {
        this.statement = statement;
        this.value = value;
        this.changes = changes;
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
        if (is<SymbolicLiteral>(first)) {
            return is<SymbolicLiteral>(second) && first.same(second) ? below : conflicting;
        }
        return is<BindingRef | SymbolicLiteral>(second) ? conflicting : first.same(second) ? below : apart;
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
        const row = tree.expressionAt(at);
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

// The arm and the fields directly above it, as far as one pattern reaches: a block and a field without a pattern end it.
function patternRows(tree: Tree, value: Id<Expression>, arm: Id<Expression>): IdList<Expression> {
    let rows = new IdList<Expression>();
    let at = value;
    while (!at.same(arm)) {
        const row = tree.expressionAt(at);
        if (is<Field>(row)) {
            if (row.structure === null) {
                rows.clear();
            } else {
                rows.append(at);
            }
            at = row.object;
            continue;
        }
        rows.clear();
        if (is<Address>(row)) {
            at = row.place;
        } else if (is<Element>(row)) {
            at = row.list;
        } else if (is<Load>(row)) {
            at = row.pointer;
        } else if (is<Extract>(row)) {
            at = row.value;
        } else if (is<Payload>(row)) {
            at = row.owner;
        } else {
            throw new Error("A held arm lies outside of its place");
        }
    }
    const row = tree.expressionAt(arm);
    if (is<Extract>(row) ? row.boxed : is<Payload>(row) && row.boxed) {
        rows.clear();
    }
    rows.append(arm);
    rows.reverse();
    return move(rows);
}

// Whether this row selects an arm in order to change it.
export function writesArm(tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressionAt(id);
    return is<Extract>(row) ? row.write : is<Payload>(row) && row.write;
}

export class HeldArms {
    private held: List<HeldArm>;
    private uses: List<ArmUse>;
    private fields: Uint32Vector;
    private rows: IdList<Expression>;
    private loops: List<LoopStart>;
    private blocks: Uint32Vector;
    private serial: uint32;

    constructor() {
        this.held = createList<HeldArm>();
        this.uses = createList<ArmUse>();
        this.fields = new Uint32Vector(notEnded);
        this.rows = new IdList<Expression>();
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

    // The changing loan at this statement starts a match for one arm of its place. The match is written into the returned row.
    add(this: mut<HeldArms>, tree: mut<Tree>, place: owned<ArmPlace>, statement: uint32): Id<HeldMatch> {
        const match = tree.holds.add(new HeldMatch(tree.heldParts.run(new IdList<HeldPart>())));
        this.serial += 1;
        appendRow(this.held, new HeldArm(move(place), match, statement, this.serial, rowCount(this.uses)));
        return match;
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
    reachWhole(this: mut<HeldArms>, root: BindingRef, statement: uint32): void {
        for (let i: uint32 = 0; i < rowCount(this.held); i += 1) {
            if (this.active(i) && rowAt(this.held, i).place.root.position === root.position) {
                this.finish(i, statement);
            }
        }
    }

    // Uses the innermost held arm for this place, and ends every held arm that the use conflicts with. The result is the number
    // of arms of the place that a held one covers.
    reach(this: mut<HeldArms>, tree: Tree, place: Location, rows: IdList<Expression> | null, at: ArmAccess): uint32 {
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
            if (step === apart) {
                continue;
            }
            const arms = row.arms;
            if (step === conflicting || rows === null || this.replaces(i, place.path)) {
                this.finish(i, at.statement);
            } else if (arms > covered) {
                found = i;
                covered = arms;
            }
        }
        if (found !== null && rows !== null) {
            this.enter(tree, found, place, rows.at(covered - 1), at);
        }
        return covered;
    }

    // Enters a use below the held arm with this number.
    enter(this: mut<HeldArms>, tree: Tree, index: uint32, place: Location, arm: Id<Expression>, at: ArmAccess): void {
        const value = at.value;
        if (value === null) {
            return;
        }
        const row: borrow<HeldArm> = rowAt(this.held, index);
        const serial = row.serial;
        const start = rowCount(row.place.path);
        const first = this.fields.count();
        let step = start;
        while (step < rowCount(place.path)) {
            const part: borrow<Component> = rowAt(place.path, step);
            if (!is<FieldPath>(part)) {
                break;
            }
            this.fields.append(part.index);
            step += 1;
        }
        const fields = new FieldRun(first, step - start, step === rowCount(place.path));
        const rows = patternRows(tree, value, arm);
        const from = this.rows.count();
        for (let i: uint32 = 0; i < rows.count(); i += 1) {
            this.rows.append(rows.at(i));
        }
        appendRow(this.uses, new ArmUse(serial, fields, from, rows.count() - 1, at.changes));
    }

    // Shared has proved that a changed part is not lent any more where a place is used that contains it or lies inside of it.
    // If that holds for every changing loan of the match, the match has ended.
    private replaces(index: uint32, path: List<Component>): boolean {
        const row: borrow<HeldArm> = rowAt(this.held, index);
        const start = rowCount(row.place.path);
        for (let i: uint32 = row.first; i < rowCount(this.uses); i += 1) {
            const use = rowAt(this.uses, i);
            if (use.held === row.serial && !use.dropped && use.changes && !this.overlaps(use, path, start)) {
                return false;
            }
        }
        return true;
    }

    private overlaps(use: ArmUse, path: List<Component>, start: uint32): boolean {
        const end = rowCount(path);
        for (let i: uint32 = 0; i < use.count; i += 1) {
            if (start + i === end) {
                return true;
            }
            const part: borrow<Component> = rowAt(path, start + i);
            if (!is<FieldPath>(part) || part.index !== this.fields.at(use.fields + i)) {
                return false;
            }
        }
        return use.complete || start + use.count === end;
    }

    // Accesses of an enclosing loop would meet this use in the next round. No loan from before the loop can live there, so they
    // ask the union again.
    private finish(this: mut<HeldArms>, index: uint32, statement: uint32): void {
        editRow(this.held, index).ended = statement;
        editRow(this.held, index).nested = false;
        const serial = rowAt(this.held, index).serial;
        const start = rowAt(this.held, index).statement;
        for (let i: uint32 = 0; i < rowCount(this.loops); i += 1) {
            const loop = rowAt(this.loops, i);
            if (loop.statement > start) {
                for (let j: uint32 = loop.use; j < rowCount(this.uses); j += 1) {
                    if (rowAt(this.uses, j).held === serial) {
                        editRow(this.uses, j).dropped = true;
                    }
                }
                return;
            }
        }
    }

    // Writes the matches that began at or after this statement. All their uses are known now.
    settle(this: mut<HeldArms>, tree: mut<Tree>, statement: uint32): void {
        for (let i = rowCount(this.held); i !== 0; i -= 1) {
            if (rowAt(this.held, i - 1).statement < statement) {
                return;
            }
            this.write(tree, i - 1);
        }
    }

    private write(this: mut<HeldArms>, tree: mut<Tree>, index: uint32): void {
        const serial = rowAt(this.held, index).serial;
        const first = rowAt(this.held, index).first;
        const match = rowAt(this.held, index).match;
        let parts = createList<ArmPart>();
        let count: uint32 = 0;
        for (let i = first; i < rowCount(this.uses); i += 1) {
            const use = rowAt(this.uses, i);
            if (use.held === serial && !use.dropped) {
                this.addPart(tree, parts, use);
                count += 1;
            }
        }
        if (count < 2) {
            return;
        }
        let ids = new IdList<HeldPart>();
        for (let i: uint32 = 0; i < rowCount(parts); i += 1) {
            const part = rowAt(parts, i);
            if (part.contained) {
                continue;
            }
            const name = referenceHome(tree, "arm");
            const row = tree.expressionAt(this.rows.at(part.use.rows + part.use.depth));
            const place = tree.expressions.add(row);
            ids.append(tree.heldParts.add(new HeldPart(name, place, part.changes)));
            editRow(parts, i).name = name;
        }
        // The rows still name their fields until every use has found its part.
        let rows = new IdList<Expression>();
        let loans = new IdList<Expression>();
        for (let i = first; i < rowCount(this.uses); i += 1) {
            const use = rowAt(this.uses, i);
            if (use.held === serial && !use.dropped) {
                this.redirect(tree, parts, use, rows, loans);
            }
        }
        for (let i: uint32 = 0; i < rows.count(); i += 1) {
            tree.reachThrough(rows.at(i), loans.at(i));
        }
        const run = tree.heldParts.run(ids);
        tree.holds.replace(match, new HeldMatch(run));
    }

    private addPart(tree: Tree, parts: mut<List<ArmPart>>, use: ArmUse): void {
        let part = new ArmPart(use);
        for (let i: uint32 = 0; i < rowCount(parts); i += 1) {
            const other = rowAt(parts, i);
            if (other.contained) {
                continue;
            }
            if (this.contains(tree, other.use, use)) {
                if (use.changes) {
                    editRow(parts, i).changes = true;
                }
                return;
            }
            if (this.contains(tree, use, other.use)) {
                part.changes = part.changes || other.changes;
                editRow(parts, i).contained = true;
            }
        }
        appendRow(parts, part);
    }

    // The use reads the loan of the part that contains it.
    private redirect(
        tree: mut<Tree>,
        parts: List<ArmPart>,
        use: ArmUse,
        rows: mut<IdList<Expression>>,
        loans: mut<IdList<Expression>>,
    ): void {
        for (let i: uint32 = 0; i < rowCount(parts); i += 1) {
            const part = rowAt(parts, i);
            const name = part.name;
            if (name !== null && this.contains(tree, part.use, use)) {
                rows.append(this.rows.at(use.rows + part.use.depth));
                loans.append(tree.read(name));
                return;
            }
        }
    }

    private contains(tree: Tree, outer: ArmUse, inner: ArmUse): boolean {
        if (outer.depth > inner.depth) {
            return false;
        }
        for (let i: uint32 = 1; i <= outer.depth; i += 1) {
            const left = tree.expressionAt(this.rows.at(outer.rows + i));
            const right = tree.expressionAt(this.rows.at(inner.rows + i));
            if (!is<Field>(left) || !is<Field>(right) || left.name !== right.name) {
                return false;
            }
        }
        return true;
    }
}
