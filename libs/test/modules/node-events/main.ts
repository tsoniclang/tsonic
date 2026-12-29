import { EventEmitter, EventSubscription, defaultMaxListeners, on, once } from "node:events";

export function main(): void {
    const emitter = new EventEmitter<string>();
    if (emitter.listenerCount("x") !== 0) {
        throw new Error("count");
    }
    if (emitter.getMaxListeners() !== defaultMaxListeners()) {
        throw new Error("maximum");
    }
}

// The checker validates these calls without executing host operations.

function checkEventEmitterConstruction(): void {
    new EventEmitter<string>();
}

function checkEventEmitterOn(
    subject: EventEmitter<string>,
    event: string,
    listener: owned<(value: string) => void>,
): void {
    subject.on(event, move(listener));
}

function checkEventEmitterOnce(
    subject: EventEmitter<string>,
    event: string,
    listener: owned<(value: string) => void>,
): void {
    subject.once(event, move(listener));
}

function checkEventEmitterPrependListener(
    subject: EventEmitter<string>,
    event: string,
    listener: owned<(value: string) => void>,
): void {
    subject.prependListener(event, move(listener));
}

function checkEventEmitterPrependOnceListener(
    subject: EventEmitter<string>,
    event: string,
    listener: owned<(value: string) => void>,
): void {
    subject.prependOnceListener(event, move(listener));
}

function checkEventEmitterOnError(subject: EventEmitter<string>, listener: owned<(error: Error) => void>): void {
    subject.onError(move(listener));
}

function checkEventEmitterEmit(subject: EventEmitter<string>, event: string, value: string): void {
    subject.emit(event, value);
}

function checkEventEmitterEmitError(subject: EventEmitter<string>, error: Error): void {
    subject.emitError(error);
}
function checkEventEmitterRemoveAllListeners(subject: EventEmitter<string>): void {
    subject.removeAllListeners();
}

function checkEventEmitterListenerCount(subject: EventEmitter<string>, event: string): void {
    subject.listenerCount(event);
}

function checkEventEmitterEventNames(subject: EventEmitter<string>): void {
    subject.eventNames();
}
function checkEventEmitterGetMaxListeners(subject: EventEmitter<string>): void {
    subject.getMaxListeners();
}

function checkEventEmitterSetMaxListeners(subject: EventEmitter<string>, count: uint32): void {
    subject.setMaxListeners(count);
}

function checkEventSubscriptionConstruction(remove: owned<() => void>): void {
    new EventSubscription(move(remove));
}
function checkEventSubscriptionClose(subject: EventSubscription): void {
    subject.close();
}
function checkEventSubscriptionIsClosed(subject: EventSubscription): void {
    subject.isClosed();
}
function checkDefaultMaxListeners(): void {
    defaultMaxListeners();
}
function checkOn(emitter: EventEmitter<string>, event: string): void {
    on<string>(emitter, event);
}
function checkOnce(emitter: EventEmitter<string>, event: string): void {
    once<string>(emitter, event);
}
