import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { Event, EventInit, EventTarget, AddEventListenerOptions } from "js:events";
import { AbortController, AbortSignal } from "js:abort";
import { console } from "js:console";

function assert(condition: boolean, message: string): void {
    if (!condition) throw new Error(message);
}

function checkEvent(): void {
    let init = new EventInit();
    assert(init.bubbles === null, "init bubbles null");
    assert(init.cancelable === null, "init cancelable null");
    assert(init.composed === null, "init composed null");
    init.bubbles = true;
    init.cancelable = true;
    init.composed = true;
    assert((init.bubbles ?? false), "init bubbles");
    assert((init.cancelable ?? false), "init cancelable");
    assert((init.composed ?? false), "init composed");

    let plain = new Event("plain");
    assert(plain.type === "plain", "plain type");
    assert(!plain.bubbles, "plain bubbles");
    assert(!plain.cancelable, "plain cancelable");
    assert(!plain.composed, "plain composed");
    assert(!plain.isTrusted, "plain trusted");
    assert(plain.timeStamp >= 0.0, "plain timeStamp");
    assert(!plain.defaultPrevented(), "plain defaultPrevented");
    plain.preventDefault();
    assert(!plain.defaultPrevented(), "non-cancelable preventDefault");

    let event = new Event("action", init);
    assert(event.type === "action", "event type");
    assert(event.bubbles, "event bubbles");
    assert(event.cancelable, "event cancelable");
    assert(event.composed, "event composed");
    assert(!event.isTrusted, "event trusted");
    assert(event.timeStamp >= 0.0, "event timeStamp");
    assert(!event.defaultPrevented(), "event defaultPrevented");
}

function checkTarget(): void {
    let target = new EventTarget();
    let basicSub = target.addEventListener("basic", (event: mut<Event>): void => {
        assert(event.target() !== null, "target");
        assert(event.currentTarget() !== null, "currentTarget");
        assert(event.composedPath().len() === 1, "path");
        event.preventDefault();
    });
    assert(!basicSub.isClosed(), "basic open");
    let basicInit = new EventInit();
    basicInit.cancelable = true;
    let basicEvent = new Event("basic", basicInit);
    assert(!target.dispatchEvent(basicEvent), "basic dispatch prevented");
    assert(basicEvent.defaultPrevented(), "basic defaultPrevented");
    basicSub.close();
    assert(basicSub.isClosed(), "basic closed");

    let options = new AddEventListenerOptions();
    assert(options.once === null, "options once null");
    assert(options.signal === null, "options signal null");
    options.once = true;
    let onceSub = target.addEventListener("once", (event: mut<Event>): void => {
        event.stopPropagation();
    }, options);
    assert(!onceSub.isClosed(), "once open");
    let onceEvent = new Event("once");
    assert(target.dispatchEvent(onceEvent), "once dispatch");
    assert(onceSub.isClosed(), "once closed");

    let signalController = new AbortController();
    let signalOptions = new AddEventListenerOptions();
    signalOptions.signal = signalController.signal.clone();
    let abortedSub = target.addEventListener("signal", (event: mut<Event>): void => {
        throw new Error("aborted listener should not run");
    }, signalOptions);
    assert(!abortedSub.isClosed(), "signal open");
    signalController.abort();
    assert(abortedSub.isClosed(), "signal closed");
    let signalEvent = new Event("signal");
    assert(target.dispatchEvent(signalEvent), "signal dispatch");
}

function checkAbort(): void {
    let controller = new AbortController();
    let liveSignal = controller.signal.clone();
    assert(!liveSignal.aborted(), "controller live");
    liveSignal.throwIfAborted();
    const called = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const mark = called.clone();
    let abortSub = liveSignal.onAbort(move((): void => { mark.value.store(true); }));
    controller.abort();
    assert(called.value.load(), "abort callback");
    assert(liveSignal.aborted(), "controller aborted");
    assert(abortSub.isClosed(), "onAbort closed");

    let controllerReason = new AbortController();
    controllerReason.abort("halt");
    assert(controllerReason.signal.aborted(), "controller reason aborted");
    assert((controllerReason.signal.reason() ?? "") === "halt", "controller reason");

    let abortedDefault = AbortSignal.abort();
    assert(abortedDefault.aborted(), "static abort");
    let threw = false;
    try {
        abortedDefault.throwIfAborted();
    } catch (error) {
        threw = true;
    }
    assert(threw, "throwIfAborted default");

    let abortedReason = AbortSignal.abort("cancelled");
    assert(abortedReason.aborted(), "static abort reason");
    assert((abortedReason.reason() ?? "") === "cancelled", "static reason");
    threw = false;
    try {
        abortedReason.throwIfAborted();
    } catch (error) {
        threw = true;
    }
    assert(threw, "throwIfAborted reason");

    const maxDelay: uint32 = 2147483647;
    let timeoutSignal = AbortSignal.timeout(maxDelay);
    assert(!timeoutSignal.aborted(), "timeout");
    timeoutSignal.throwIfAborted();

    let anyInputs: AbortSignal[] = [];
    anyInputs.push(AbortSignal.abort());
    let anySignal = AbortSignal.any(anyInputs);
    assert(anySignal.aborted(), "any");
}

export function main(): void {
    checkEvent();
    checkTarget();
    checkAbort();
    console.log("events listeners ok");
}
