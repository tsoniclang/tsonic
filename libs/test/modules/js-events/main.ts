import { AddEventListenerOptions, Event, EventInit, EventSubscription, EventTarget } from "js:events";

export function main(): void {
    let event = new Event("open");
    if (event.type !== "open" || event.defaultPrevented()) {
        throw new Error("event");
    }
    event.preventDefault();
    if (event.defaultPrevented()) {
        throw new Error("not cancelable");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkAddEventListenerOptionsFields(subject: AddEventListenerOptions): void {
    observe(subject.once);
    observe(subject.signal);
}

function checkAddEventListenerOptionsConstruction(): void {
    new AddEventListenerOptions();
}

function checkEventFields(subject: Event): void {
    observe(subject.type);
    observe(subject.bubbles);
    observe(subject.cancelable);
    observe(subject.composed);
    observe(subject.timeStamp);
    observe(subject.isTrusted);
}

function checkEventConstruction(type: string): void {
    new Event(type);
}
function checkEventTarget(subject: Event): void {
    subject.target();
}
function checkEventCurrentTarget(subject: Event): void {
    subject.currentTarget();
}
function checkEventDefaultPrevented(subject: Event): void {
    subject.defaultPrevented();
}
function checkEventPreventDefault(subject: mut<Event>): void {
    subject.preventDefault();
}
function checkEventStopPropagation(subject: mut<Event>): void {
    subject.stopPropagation();
}
function checkEventStopImmediatePropagation(subject: mut<Event>): void {
    subject.stopImmediatePropagation();
}
function checkEventComposedPath(subject: Event): void {
    subject.composedPath();
}

function checkEventInitFields(subject: EventInit): void {
    observe(subject.bubbles);
    observe(subject.cancelable);
    observe(subject.composed);
}

function checkEventInitConstruction(): void {
    new EventInit();
}
function checkEventSubscriptionClose(subject: mut<EventSubscription>): void {
    subject.close();
}
function checkEventSubscriptionIsClosed(subject: EventSubscription): void {
    subject.isClosed();
}
function checkEventTargetConstruction(): void {
    new EventTarget();
}

function checkEventTargetAddEventListener(
    subject: mut<EventTarget>,
    type: string,
    listener: owned<(event: mut<Event>) => void>,
): void {
    subject.addEventListener(type, move(listener));
}

function checkEventTargetDispatchEvent(subject: mut<EventTarget>, event: mut<Event>): void {
    subject.dispatchEvent(event);
}
