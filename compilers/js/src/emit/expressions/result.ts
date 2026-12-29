import { nativeStep } from "../cleanup/groups.js";
import {
    signalCompleted as completed,
    signalReplacement as replacement,
    signalFailed as failed,
} from "@program/targets/control/bodies";
import { checkResults, explicitWork } from "../cleanup/groups.js";
import { writeSignal, protectedWork } from "../cleanup/entries.js";
import { type Event } from "@program/targets/control/events";
import { keywordEmpty } from "../../tree/literal.js";
import { type mut, type uint32 } from "@platform/core";
import { Stored } from "../frame/address.js";
import { held } from "../values/place.js";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { Binding } from "../../tree/binding.js";
import { Assign } from "../../tree/expression.js";
import { Evaluate, type Statement, Variable } from "../../tree/statement.js";
import { type ExpressionId, reference } from "../frame/expression.js";

function variable(frame: mut<Frame>): ExpressionId {
    const id = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(id, null));
    return reference(frame.link.tree, id);
}

export function temporary(frame: mut<Frame>, keyed: boolean): Stored {
    const base = variable(frame);
    return new Stored(base, keyed ? variable(frame) : null);
}

export function assign(frame: mut<Frame>, items: mut<IdList<Statement>>, result: Stored, value: Stored): void {
    const write = frame.link.tree.addExpression(new Assign(result.value, value.value));
    items.append(frame.link.tree.addStatement(new Evaluate(write)));
    const key = result.key;
    const other = value.key;
    if (key !== null && other !== null) {
        const store = frame.link.tree.addExpression(new Assign(key, other));
        items.append(frame.link.tree.addStatement(new Evaluate(store)));
    }
}

export function protectedOperation(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    value: Stored,
    effect: boolean,
): Stored {
    let items = frame.leave();
    if (!event.reachable) {
        for (let i: uint32 = 0; i < items.count(); i += 1) {
            frame.include(items.at(i));
        }
        return value;
    }
    let result = value;
    const replacing = explicitWork(frame, source, event, replacement);
    if (!replacing) {
        nativeStep(frame, source, event, replacement);
    }
    const protects = explicitWork(frame, source, event, failed);
    if (!protects) {
        nativeStep(frame, source, event, failed);
    }
    if (replacing || protects) {
        if (effect) {
            items.append(frame.link.tree.addStatement(new Evaluate(value.value)));
            result = new Stored(frame.link.tree.addExpression(keywordEmpty), null);
        } else {
            result = temporary(frame, value.key !== null);
            assign(frame, items, result, value);
        }
        const block = frame.link.tree.block(items);
        if (replacing) {
            writeSignal(frame, source, event, replacement, block);
        } else {
            protectedWork(frame, source, block, event, null);
        }
    } else {
        for (let i: uint32 = 0; i < items.count(); i += 1) {
            frame.include(items.at(i));
        }
    }
    return result;
}

export function delivery(frame: mut<Frame>, source: Source, event: Event, value: Stored): Stored {
    let result = value;
    if (!event.reachable) {
        return result;
    }
    checkResults(frame, source, event);
    if (explicitWork(frame, source, event, completed)) {
        result = held(frame, result);
        writeSignal(frame, source, event, completed, null);
    }
    return result;
}
