import type { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import { pointer } from "../../layout/loan.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Cleanup } from "@program/targets/control/cleanup";
import { is, move, type owned } from "@platform/core";
import type { borrow, uint32 } from "@platform/core";
import type { Domain, SelectedBody, Signature } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";

export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    return selection.body(number, domain);
}

function borrowedInput(program: Program, layout: Layout, body: SelectedBody, id: BindingRef): boolean {
    const input = body.binding(id);
    return !input.mode.owned() && (pointer(program, input.type, input.mode, layout) || layout.lifetime(input.type));
}

export function callerLoan(program: Program, layout: Layout, body: SelectedBody): boolean {
    const signature: borrow<Signature> = body.signature;
    const receiver = signature.receiver;
    if (receiver !== null && borrowedInput(program, layout, body, receiver)) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        if (borrowedInput(program, layout, body, rowAt(signature.parameters, i))) {
            return true;
        }
    }
    const id = body.id;
    if (rowCount(signature.captures) === 0 || is<Id<InstanceKey>>(id)) {
        return false;
    }
    if (!program.callableOnce(program.closure(id).type)) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
        if (borrowedInput(program, layout, body, rowAt(signature.captures, i))) {
            return true;
        }
    }
    return false;
}

export class Source {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly body: borrow<SelectedBody, body>;
    readonly cleanup: Cleanup;
    constructor(program: Program, layout: Layout, body: SelectedBody, cleanup: owned<Cleanup>) {
        this.program = program;
        this.layout = layout;
        this.body = body;
        this.cleanup = move(cleanup);
    }
}
