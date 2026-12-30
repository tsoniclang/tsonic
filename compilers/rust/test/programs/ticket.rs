// Native providers for the checked-program example. The client supplies a
// bounded schedule. Neither the fixture nor its bindings know any route ids.
use std::{cell::{Cell, RefCell}, pin::Pin, task::{Context, Poll}};
use tsonic_runtime::{Failure, Text};

thread_local! {
    static ROUND: Cell<u32> = const { Cell::new(0) };
    static LIMIT: Cell<u32> = const { Cell::new(0) };
    static MODE: Cell<&'static str> = const { Cell::new("") };
    static LOG: RefCell<Vec<&'static str>> = const { RefCell::new(Vec::new()) };
}

fn note(text: &'static str) { LOG.with_borrow_mut(|log| log.push(text)); }

pub fn prepare(limit: u32, mode: &'static str) {
    assert!(LOG.with_borrow(Vec::is_empty));
    ROUND.set(0);
    LIMIT.set(limit);
    MODE.set(mode);
}

pub fn trace() -> Vec<&'static str> { LOG.take() }

pub struct Ticket;

impl Drop for Ticket {
    fn drop(&mut self) { note("end"); }
}

pub fn more() -> bool {
    note("more");
    let i = ROUND.get();
    assert!(i <= LIMIT.get(), "a false test must leave the loop");
    ROUND.set(i + 1);
    i < LIMIT.get()
}

pub fn check() -> Result<(), Failure> {
    note("check");
    if MODE.get() == "check" { Err(Failure::new(Text::literal("check"), "check")) }
    else { Ok(()) }
}

pub fn record() { note("record"); }

pub struct Tick { pending: bool, done: bool }

pub fn tick() -> Tick {
    note("tick");
    Tick { pending: false, done: false }
}

impl Future for Tick {
    type Output = Result<(), Failure>;

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        assert!(!self.done, "repolled completed tick");
        assert!(!tsonic_runtime::task::closing(cx), "a native close must not poll");
        // The wait polls once more to leave its waker, so a pending tick can see several polls before its close.
        if MODE.get() == "close" && self.pending {
            return Poll::Pending;
        }
        if MODE.get() != "ready" && !self.pending {
            self.pending = true;
            note("pause");
            cx.waker().wake_by_ref();
            return Poll::Pending;
        }
        self.done = true;
        note("deliver");
        if MODE.get() == "delivery" {
            return Poll::Ready(Err(Failure::new(Text::literal("delivery"), "tick")));
        }
        Poll::Ready(Ok(()))
    }
}

impl Drop for Tick {
    fn drop(&mut self) {
        if !self.done { note("close"); }
    }
}

// The hook obtains a producer. Disposing it must take its unopened close
// route with no request for an item, even on an earlier check failure.
#[allow(non_snake_case)]
pub fn endTicket() -> tsonic_runtime::sequence::Sequence<i32> {
    use tsonic_runtime::task::Delivery::Closed;
    note("endTicket");
    tsonic_runtime::sequence::sequence(|items| async move {
        let Closed(result) = items.start().await else { panic!("unexpected request") };
        note("E");
        if MODE.get() == "empty" { Closed(result) }
        else { Closed(Err(Failure::new(Text::literal("E_error"), "E"))) }
    })
}
