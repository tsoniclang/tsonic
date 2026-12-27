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
        if MODE.get() != "ready" && !self.pending {
            self.pending = true;
            note("pause");
            cx.waker().wake_by_ref();
            return Poll::Pending;
        }
        assert_ne!(MODE.get(), "close", "a native close must not poll again");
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
