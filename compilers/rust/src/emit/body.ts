import { EnvironmentHome } from "../tree/choices.js";
import { Temporary } from "../tree/binding.js";
import { kindUnion } from "@types/domains/domains";
import { ArmSource } from "./values/arm.js";
import { convertUnion } from "./values/union.js";
import { localMode, primaryWord } from "./frame/bindings.js";
import { environmentRole } from "@program/targets/selection/suggestions";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { is, move } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { attrCname, attrInline } from "@program/rows/attributes";
import { ConstructorBody, SequenceBody, AsyncSequence, Task } from "@program/targets/control/bodies";
import type { Signature, Domain } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import { Refusal, siteOf } from "@program/targets/refusal";
import { marks, compatible } from "./attributes.js";
import { projectCleanup, enterRegion } from "./cleanup/input.js";
import { constructorBlock, declareReceiver } from "./expressions/receiver.js";
import { homes, retained, spellings } from "./frame/bindings.js";
import { Frame } from "./frame/frame.js";
import type { Link } from "./frame/link.js";
import { Source, callerLoan, selectedBody } from "./frame/source.js";
import { sealRoutine, needsFrame } from "./routine.js";
import { writeStatement } from "./statements/statement.js";
import { closeUnopened } from "./suspension/close.js";
import { Binding } from "../tree/binding.js";
import { cloneValue } from "./types/generic.js";
import { Effects, Convention, Routine } from "../tree/routine.js";
import { Hold, Storage } from "../tree/statement.js";
import { Parameter } from "../tree/type.js";

// The signature separates borrowed inputs from local values before the body can suspend.
function initializeHomes(frame: mut<Frame>, page: Source): void {
    const signature: borrow<Signature> = page.body.signature;
    for (let i: uint32 = 0; i < rowCount(signature.homes); i += 1) {
        const home = rowAt(signature.homes, i);
        const owner = frame.name(home.home);
        let value = frame.local(home.input);
        const destination = page.body.binding(home.home);
        const input = page.body.binding(home.input);
        if (
            input.name !== null &&
            destination.name !== null &&
            input.name === destination.name &&
            input.type.same(destination.type) &&
            page.program.types.kind(destination.type).numeric() &&
            !destination.mutable &&
            !input.mutable &&
            !destination.mode.mutable() &&
            !destination.storage.addressRequired &&
            !destination.storage.captured &&
            !destination.storage.sharedCell &&
            !destination.storage.requiresBacking &&
            !frame.tree.isReference(value) &&
            !frame.tree.bindings.at(owner).manual
        ) {
            frame.tree.redirect(owner, value);
            continue;
        }
        if (
            localMode(page.layout, destination).owned() &&
            input.mode.read() &&
            page.program.types.kind(input.type).same(kindUnion) &&
            page.layout.viewAddress(input.type) &&
            !frame.wholeBinding(page, home.input)
        ) {
            // A view borrows its payload, not the enclosing enum.
            const source = new ArmSource(input.type, value, true, false);
            value = convertUnion(frame, page, source, destination.type, false);
        } else if (destination.mode.owned() && frame.tree.isReference(value)) {
            value = frame.tree.dereference(value);
            if (!page.layout.bitwise(destination.type)) {
                value = frame.expression(cloneValue(page, destination.type, value));
            }
        }
        frame.statement(new Hold(owner, value));
    }
}

export function writeBody(link: mut<Link>, number: uint32, domain: Domain): Routine | Refusal {
    const body = selectedBody(link.layout.selection, number, domain);
    const id = body.id;
    const signature: borrow<Signature> = body.signature;
    const waits = is<Task | AsyncSequence>(body.form);
    const yields = is<SequenceBody | AsyncSequence>(body.form);
    const pinned = needsFrame(body);
    const origin = is<Id<InstanceKey>>(id) ? link.program.instance(id).origin : link.program.closure(id).origin;
    const symbol = link.program.attributes.find(origin, attrCname);
    if (
        is<Id<InstanceKey>>(id) &&
        symbol !== null &&
        (waits || yields || signature.fails || !compatible(link.program, link.program.instance(id).signature))
    ) {
        return new Refusal(
            "RUST_ATTRIBUTE",
            "Rust cname requires a synchronous, infallible C-compatible signature",
            siteOf(link.program, symbol.site),
        );
    }
    const attributes = marks(link.tree, link.program, link.layout, origin, null);
    const inline =
        !waits && !yields && !pinned && body.cost <= 64 && link.program.attributes.find(origin, attrInline) === null;
    const first = link.tree.bindings.count();
    const environment =
        rowCount(signature.captures) === 0
            ? null
            : link.tree.bindings.add(
                  new Binding(
                      null,
                      new Temporary(new EnvironmentHome(), primaryWord(environmentRole.names(null))),
                      false,
                      null,
                  ),
              );
    let storage = homes(link.tree, link.program, link.layout, body, environment);
    const selected = retained(body, storage);
    let cleanup = projectCleanup(body, selected);
    const page = new Source(link.program, link.layout, body, move(cleanup));
    let frame = new Frame(link.tree, body, page.cleanup, move(storage));
    frame.environment = environment;
    const form = body.form;
    if (is<Task>(form) && form.prefix !== null && callerLoan(page.program, page.layout, page.body)) {
        frame.boundary = form.prefix;
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        const input = rowAt(signature.parameters, i);
        const name = frame.name(input);
        if (frame.tree.bindings.at(name).manual) {
            const local = new Parameter(name, frame.type(page, input));
            frame.statement(new Storage(local, true));
        } else if (frame.tree.bindings.at(name).rebound) {
            // The caller lends into the initial value. A replacement can carry a different loan.
            let local = new Hold(name, frame.tree.read(name));
            local.annotation = frame.type(page, input);
            frame.statement(local);
        }
    }
    for (let i: uint32 = 0; i < rowCount(page.cleanup.regions); i += 1) {
        const region = rowAt(page.cleanup.regions, i);
        if (region !== null && region.enter === null) {
            enterRegion(frame, region);
        }
    }
    initializeHomes(frame, page);
    if (is<ConstructorBody>(form)) {
        declareReceiver(frame, page, form.receiver);
    }
    const initial: borrow<Suspension | null> = body.initial;
    if (initial !== null) {
        closeUnopened(frame, page, initial);
    }
    writeStatement(frame, page, body.root);
    const written = frame.end();
    frame.emission.check();
    const block = is<ConstructorBody>(form) ? constructorBlock(frame, page, form.receiver, written) : written;
    const effects = new Effects(
        signature.fails,
        new Convention(waits, yields, frame.callsSelf, false),
        attributes,
        inline,
    );
    const row = sealRoutine(frame, page, block, effects);
    spellings(frame.tree, first, page, frame.first, frame.origins);
    return row;
}

export function routine(link: mut<Link>, number: uint32, domain: Domain): Refusal | null {
    const item = writeBody(link, number, domain);
    if (is<Refusal>(item)) {
        return item;
    }
    const id = selectedBody(link.layout.selection, number, domain).id;
    if (is<Id<InstanceKey>>(id) && !link.layout.families.groups.routine(id).same(id)) {
        return null;
    }
    link.tree.items.add(item);
    return null;
}
