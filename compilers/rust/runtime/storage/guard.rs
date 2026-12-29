#![forbid(unsafe_code)]

// An unwinding native panic is terminal even in a debug build. Keep the
// guard outside the native stack so Rust drops native locals first.
pub fn native<T>(call: impl FnOnce() -> T) -> T {
    struct Abort;
    impl Drop for Abort {
        fn drop(&mut self) { std::process::abort(); }
    }
    let guard = Abort;
    let value = call();
    std::mem::forget(guard);
    value
}

use crate::{Failure, task::{Delivery::{self, Closed, Delivered}, closing}};
use std::{future::{Future, poll_fn}, pin::{Pin, pin}, task::Poll};

// Only owned foreign resources use this representation. A borrowed
// call sees the very same object. An owned call takes the field back.
#[repr(transparent)]
pub struct Native<T>(pub T);

impl<T> crate::Release for Native<T> {
    fn release(self) { native(|| drop(self.0)) }
}

impl<T> std::ops::Deref for Native<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.0 }
}

impl<T> std::ops::DerefMut for Native<T> {
    fn deref_mut(&mut self) -> &mut T { &mut self.0 }
}

// Field order also protects destruction of a future before its first poll.
// Moving both fields together into parts preserves the guard until the
// pinned future has been dropped.
struct AbortOnUnwind;

impl Drop for AbortOnUnwind {
    fn drop(&mut self) {
        if std::thread::panicking() { std::process::abort(); }
    }
}

struct Guarded<F>(F, AbortOnUnwind);

impl<F> Guarded<F> {
    fn parts(self) -> (F, AbortOnUnwind) { (self.0, self.1) }
}

// A close poll runs the adapter, never the native future. The pinned
// binding is destroyed before the guard on completion and cancellation.
pub fn native_future<F: Future>(
    future: F, close: impl FnOnce(Pin<&mut F>) -> Result<(), Failure>,
) -> impl Future<Output = Delivery<F::Output>> {
    let guard = Guarded(future, AbortOnUnwind);
    async move {
        let (future, _guard) = guard.parts();
        let mut inner = pin!(future);
        let mut close = Some(close);
        poll_fn(|cx| {
            if closing(cx) {
                let close = close.take().unwrap();
                Poll::Ready(Closed(native(|| close(inner.as_mut()))))
            } else {
                native(|| inner.as_mut().poll(cx)).map(Delivered)
            }
        }).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{fault, task::{self, close_context}};
    use std::{cell::Cell, rc::Rc};

    #[test]
    fn closing_calls_adapter_then_drops_without_polling() {
        let seen = Cell::new(0);
        struct Mark<'a>(&'a Cell<i32>);
        impl Drop for Mark<'_> {
            fn drop(&mut self) { assert_eq!(self.0.replace(2), 1); }
        }
        let marker = Mark(&seen);
        {
            let future = pin!(native_future(async move {
                drop(marker);
                panic!("polled during close");
            }, |_| {
                assert_eq!(seen.replace(1), 0);
                Err(fault::bounds("close"))
            }));
            let Poll::Ready(Closed(Err(error))) = future.poll(&mut close_context()) else { panic!() };
            assert_eq!(error.place(), "close");
        }
        assert_eq!(seen.get(), 2);
    }

    #[test]
    fn native_failure_text_is_taken_once_at_delivery() {
        crate::start::finish(async {
            let message = Rc::new(Cell::new("early"));
            let error = message.clone();
            let task = task::begin_with(native_future(async move { error }, |_| panic!()),
                |value| Delivery::Failed(Failure::new(crate::Text::from(value.get()), "foreign")),
                |_: ()| panic!(), "call")?;
            message.set("late");
            let Delivery::Failed(error) = task.wait().await else { panic!() };
            message.set("changed");
            assert_eq!(error.message().as_str(), "late");
            Ok(())
        }).unwrap();
    }

    #[test]
    fn ordinary_errors_cross_the_boundary() {
        assert_eq!(native(|| Err::<(), i32>(3)), Err(3));
        assert_eq!(native(|| String::from("ok")), "ok");
    }
}

#[cfg(test)]
mod owners {
    use crate::{Native, Release};
    use std::cell::RefCell;

    struct Row<'a>(usize, &'a RefCell<Vec<usize>>);
    impl Drop for Row<'_> {
        fn drop(&mut self) { self.1.borrow_mut().push(self.0); }
    }

    #[test]
    fn release_returns_native_rows_once_in_reverse_order() {
        let ends = RefCell::new(Vec::new());
        let rows: Vec<_> = (0..5).map(|i| Native(Row(i, &ends))).collect();
        rows.release();
        assert_eq!(*ends.borrow(), [4, 3, 2, 1, 0]);
    }
}
