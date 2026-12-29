import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { List } from "./events/list";
import { ByteQueue } from "./streams/bytes";
import { Waiters } from "./streams/wait";
import { Wake } from "./tasks/completion";
import { Owner, Warning } from "./events/registry";
import { Registration, Ticks } from "./timers/handles";

function check(value: boolean, what: string): void {
    if (!value) {
        throw new Error(what);
    }
}

function ignoreNumber(n: int32): void {}
function ignoreLine(line: string): void {}

function privateDelivery(): void {
    const owner = new Owner();
    const calls = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    const seen = calls.clone();
    const inner = owner.clone();
    const first = owner.privateListener(
        9,
        move((code: int32): void => {
            seen.value.store(code);
            inner.dispatchPrivate(9, code + 1);
        }),
    );
    const count = calls.clone();
    owner.privateListener(
        9,
        move((code: int32): void => {
            count.value.store(count.value.load() * 10 + code);
        }),
    );
    owner.dispatchPrivate(9, 2);
    check(calls.value.load() === 232, "nested delivery");
    first.detach();
    owner.endPrivate(9);
    owner.dispatchPrivate(9, 3);
    check(calls.value.load() === 232, "retirement");
    const lease = owner.signalListener(12, ignoreNumber);
    const signal = lease.detach();
    check(signal !== null && signal === 12 && lease.detach() === null, "signal lease");
    owner.close(ignoreNumber);
}

function warningOrder(): void {
    const owner = new Owner();
    const calls = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    const seen = calls.clone();
    owner.warningListener(
        move((message: string, name: string, code: string | null, detail: string | null): void => {
            seen.value.store(seen.value.load() * 10 + (message === "one" ? 1 : 2));
        }),
    );
    const a = new Warning("one", "W", "CODE", "detail");
    check(a.line(7) === "(node:7) [CODE] W: one\ndetail\n", "stderr");
    check(owner.enqueue(a) && !owner.enqueue(new Warning("two", "W", null, null)), "one turn");
    owner.ending(true, 0, 7, ignoreLine, ignoreNumber);
    check(calls.value.load() === 12, "flush");
    check(!owner.uncaught("absent", true), "unhandled");
    const ticket = owner.failureListener(
        false,
        (message: string, name: string, code: string | null, detail: string | null): void => {},
    );
    check(owner.uncaught("task", true), "fallback");
    ticket.detach();
    owner.ending(false, 0, 7, ignoreLine, ignoreNumber);
}

function timers(): void {
    const once = new Registration();
    once.invoke(false, (): void => {
        check(once.closed(), "closed before call");
    });
    check(!once.cancel() && !once.wasCancelled(), "fired");
    const repeat = new Registration();
    repeat.invoke(true, (): void => {
        repeat.cancel();
    });
    repeat.invoke(true, (): void => {
        throw new Error("retired");
    });
    check(repeat.wasCancelled() && !repeat.cancel(), "cancelled");
    const failed = new Registration();
    try {
        failed.invoke(true, (): void => {
            throw new Error("bad tick");
        });
    } catch {}
    check(failed.closed(), "failed tick");
    const ticks = new Ticks();
    check(!ticks.take() && ticks.push() && !ticks.push(), "coalesce");
    check(ticks.take() && ticks.take() && !ticks.take(), "two ticks");
    check(ticks.close() && !ticks.close() && !ticks.push(), "closed");
}

function queue(): void {
    let chunks = new ByteQueue();
    chunks.push([1, 2]);
    chunks.push([]);
    check(chunks.count() === 2 && chunks.byteCount() === 2, "units");
    check(chunks.take()[1] === 2 && !chunks.isEmpty(), "first");
    chunks.push([3]);
    check(chunks.take().len() === 0 && chunks.wants(0, 2), "pending demand");
    check(chunks.backpressured(1) && chunks.take()[0] === 3 && chunks.isEmpty(), "pressure");
    let list = new List<string>();
    const first = list.append("one");
    list.append("two");
    const snapshot = list.snapshot();
    list.remove(first);
    check(snapshot.value[0].value.id.load() === 0 && snapshot.value[0].value.handler === "one", "retired");
    check(list.snapshot().value.len() === 1, "live");
}

export async function main(): Task<void> {
    queue();
    const cell = new Wake();
    cell.wake();
    await cell.wait();
    const one = new Waiters();
    const two = new Waiters();
    const work = one.either(two);
    two.wake();
    await move(work);
    one.wake();
    privateDelivery();
    warningOrder();
    timers();
}
