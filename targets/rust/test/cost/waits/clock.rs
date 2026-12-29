use std::cell::Cell;
use std::pin::Pin;
use std::task::{Context, Poll};
use tsonic_runtime::Failure;

thread_local! {
    static TURNS: Cell<u32> = const { Cell::new(0) };
}

pub fn take_turns() -> u32 { TURNS.with(|count| count.replace(0)) }

pub struct Tick(bool);

pub fn tick() -> Tick { Tick(false) }

impl Future for Tick {
    type Output = Result<(), Failure>;

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.0 { return Poll::Ready(Ok(())); }
        self.0 = true;
        TURNS.with(|n| n.set(n.get() + 1));
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}
