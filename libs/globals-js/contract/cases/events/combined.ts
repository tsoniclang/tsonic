import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { AbortController, AbortSignal } from "js:abort";
import { console } from "js:console";

function expect(condition: boolean, message: string): void {
    if (!condition) {
        throw new Error(message);
    }
}

function checkThrowIfAbortedAfterAbort(aggregate: AbortSignal): void {
    let afterThrew = false;
    let afterMessage = "";
    try {
        aggregate.throwIfAborted();
    } catch (error) {
        afterThrew = true;
        afterMessage = error.message;
    }
    expect(afterThrew, "throwIfAborted after abort");
    expect(afterMessage === "AbortError: first", "throwIfAborted reason message");

    console.log("events combined ok");
}

export function main(): void {
    let c1 = new AbortController();
    let c2 = new AbortController();
    let c3 = new AbortController();
    expect(!c1.signal.aborted(), "c1 initially active");
    expect(!c2.signal.aborted(), "c2 initially active");
    expect(!c3.signal.aborted(), "c3 initially active");

    let inputs: AbortSignal[] = [c1.signal.clone(), c2.signal.clone(), c3.signal.clone()];
    let aggregate = AbortSignal.any(inputs);
    expect(!aggregate.aborted(), "aggregate initially active");

    let aggregateRuns = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    let closedRuns = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    let aggregateRunsView = aggregateRuns.clone();
    let closedRunsView = closedRuns.clone();

    let aggregateSub = aggregate.onAbort(move((): void => {
        aggregateRunsView.value.store(aggregateRunsView.value.load() + 1);
    }));
    expect(!aggregateSub.isClosed(), "aggregate observer open");

    let closedSub = aggregate.onAbort(move((): void => {
        closedRunsView.value.store(closedRunsView.value.load() + 1);
    }));
    expect(!closedSub.isClosed(), "closed observer open");
    closedSub.close();
    expect(closedSub.isClosed(), "closed observer closed");

    aggregate.throwIfAborted();
    expect(aggregateRuns.value.load() === 0, "aggregate observer no run before abort");
    expect(closedRuns.value.load() === 0, "closed observer no run before abort");

    c1.abort("first");
    expect(c1.signal.aborted(), "c1 aborted");
    expect((c1.signal.reason() ?? "") === "first", "c1 reason");
    expect(aggregate.aborted(), "aggregate aborted");
    expect((aggregate.reason() ?? "") === "first", "aggregate reason first");
    expect(aggregateRuns.value.load() === 1, "aggregate observer ran once");
    expect(closedRuns.value.load() === 0, "closed observer did not run");
    expect(!c2.signal.aborted(), "c2 still active");
    expect(!c3.signal.aborted(), "c3 still active");

    c2.abort("second");
    expect(c2.signal.aborted(), "c2 aborted");
    expect((c2.signal.reason() ?? "") === "second", "c2 reason");
    expect((aggregate.reason() ?? "") === "first", "aggregate reason preserved after second");
    expect(aggregateRuns.value.load() === 1, "aggregate observer count after second");

    c3.abort("third");
    expect(c3.signal.aborted(), "c3 aborted");
    expect((c3.signal.reason() ?? "") === "third", "c3 reason");
    expect((aggregate.reason() ?? "") === "first", "aggregate reason preserved after third");
    expect(aggregateRuns.value.load() === 1, "aggregate observer count after third");
    expect(closedRuns.value.load() === 0, "closed observer count final");

    checkThrowIfAbortedAfterAbort(aggregate);
}
