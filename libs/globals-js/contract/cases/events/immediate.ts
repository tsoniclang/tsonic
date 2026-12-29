import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { console } from "js:console";
import { Event, EventInit, EventTarget } from "js:events";

export function main(): void {
    let target = new EventTarget();
    const firstCount = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const secondCount = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const firstShared = firstCount.clone();
    const secondShared = secondCount.clone();

    let firstSub = target.addEventListener("ping", move((event: mut<Event>): void => {
        firstShared.value.store(firstShared.value.load() + 1);
        event.stopImmediatePropagation();
        event.preventDefault();
    }));
    if (firstSub.isClosed()) throw new Error("first sub closed early");

    const secondSub = target.addEventListener("ping", move((event: mut<Event>): void => {
        secondShared.value.store(secondShared.value.load() + 1);
    }));
    if (secondSub.isClosed()) throw new Error("second sub closed early");

    let firstInit = new EventInit();
    firstInit.bubbles = true;
    firstInit.cancelable = true;
    firstInit.composed = true;
    let first = new Event("ping", firstInit);
    if (target.dispatchEvent(first)) throw new Error("first dispatch not prevented");

    if (firstCount.value.load() !== 1) throw new Error("first did not run");
    if (secondCount.value.load() !== 0) throw new Error("second ran during stop");
    if (!first.defaultPrevented()) throw new Error("first default not prevented");
    if (first.type !== "ping" || !first.bubbles || !first.cancelable
        || !first.composed || first.isTrusted) throw new Error("first props");

    firstSub.close();
    if (!firstSub.isClosed()) throw new Error("first sub not closed");

    let secondInit = new EventInit();
    secondInit.bubbles = false;
    secondInit.cancelable = true;
    secondInit.composed = false;
    let second = new Event("ping", secondInit);
    if (!target.dispatchEvent(second)) throw new Error("second dispatch not allowed");

    if (firstCount.value.load() !== 1) throw new Error("first ran after close");
    if (secondCount.value.load() !== 1) throw new Error("second did not run once");
    if (second.defaultPrevented()) throw new Error("second default prevented");
    if (second.type !== "ping" || second.bubbles || !second.cancelable
        || second.composed || second.isTrusted) throw new Error("second props");
    if (secondSub.isClosed()) throw new Error("second sub closed");

    console.log("events immediate ok");
}
