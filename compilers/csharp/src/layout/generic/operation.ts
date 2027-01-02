// Operations of a native class that keeps the values of its parameters, such as Allocation<H, T>. C# writes one call
// with the parameters for all applications, so a body that uses one can have parameters too.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { ExternalForms } from "@program/targets/external-forms";
import { storedHandle, storedSlot } from "../class.js";

export class Operations {
    // By external operation: one more than the first application, or zero if each application has a call of its own.
    private readonly firsts: Uint32Vector;

    constructor(program: Program) {
        const count = program.externals();
        let firsts = zeros(count);
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<ExternalKey>(i);
            if (uniform(program, id)) {
                const row = program.external(id);
                const first = seen.insert(row.origin.node.position, row.overload, i) ?? i;
                firsts.replace(i, first + 1);
            }
        }
        this.firsts = move(firsts);
    }

    // Shared compares bodies by it: two applications with one native call are the same step.
    forms(program: Program): ExternalForms {
        let proposed = new PairIndex();
        for (let i: uint32 = 0; i < this.firsts.count(); i += 1) {
            const first = this.firsts.at(i);
            if (first !== 0) {
                proposed.insert(i, 0, first - 1);
            }
        }
        let forms = new ExternalForms(program, proposed);
        for (let i: uint32 = 0; i < this.firsts.count(); i += 1) {
            if (this.firsts.at(i) !== 0) {
                forms.settle(new Id<ExternalKey>(i));
            }
        }
        return move(forms);
    }

    first(id: Id<ExternalKey>): uint32 | null {
        const first = this.firsts.at(id.position);
        return first === 0 ? null : first - 1;
    }
}

function uniform(program: Program, id: Id<ExternalKey>): boolean {
    const row = program.external(id);
    const owner = row.application.owner;
    if (
        owner === null ||
        row.pattern === null ||
        row.application.actuals.count !== 0 ||
        row.rules.effects.runtime !== null ||
        row.rules.effects.foreign !== null ||
        !storedHandle(program, owner)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        if (!storedSlot(program, owner, i)) {
            return false;
        }
    }
    return true;
}
