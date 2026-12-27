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
use std::{future::{Future, poll_fn}, mem::ManuallyDrop, pin::{Pin, pin}, task::Poll};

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

struct Guarded<F>(ManuallyDrop<F>);

impl<F> Drop for Guarded<F> {
    fn drop(&mut self) {
        // Drop in place exactly once under the same panic policy as poll.
        native(|| unsafe { ManuallyDrop::drop(&mut self.0) });
    }
}

// The adapter owns deregistration and its failure. Never poll a native
// future with the close context. Keep the raw output until its delivery.
pub fn native_future<F: Future>(
    future: F, close: impl FnOnce(Pin<&mut F>) -> Result<(), Failure>,
) -> impl Future<Output = Delivery<F::Output>> {
    let guard = Guarded(ManuallyDrop::new(future));
    async move {
        let mut guard = pin!(guard);
        let mut close = Some(close);
        poll_fn(|cx| {
            // Guarded drops its pinned field in place and never moves it.
            let inner = unsafe { guard.as_mut().map_unchecked_mut(|wrapper| &mut *wrapper.0) };
            if closing(cx) {
                let close = close.take().unwrap();
                Poll::Ready(Closed(native(|| close(inner))))
            } else {
                native(|| inner.poll(cx)).map(Delivered)
            }
        }).await
    }
}

pub fn native_iterator<I, T>(
    iterator: I, convert: fn(I::Item) -> T, end: fn(T) -> Result<(), Failure>,
    close: fn(&mut I) -> Result<(), Failure>,
) -> crate::sequence::Sequence<T>
where I: Iterator + 'static, T: 'static {
    let mut guard = Guarded(ManuallyDrop::new(iterator));
    // The producer owns the iterator. Items stays in the frame. Both
    // suspension sites run the same adapter synchronously on close.
    unsafe {
        crate::sequence::sequence(move |items| async move {
            let mut next = items.start().await;
            loop {
                if let Closed(mut result) = next {
                    crate::remember(&mut result, native(|| close(&mut guard.0)));
                    return Closed(result);
                }
                let Some(value) = native(|| guard.0.next()) else { return Delivered(()) };
                next = items.give(native(|| convert(value)), end).await;
            }
        })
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
    fn iterator_steps_only_when_requested_and_closes_even_unopened() {
        for requested in [true, false] {
            let count = Rc::new(Cell::new(0));
            let steps = count.clone();
            let iter = (0..10).inspect(move |_| steps.set(steps.get() + 1));
            let sequence = native_iterator(iter, |item| item + 5, |_| Ok(()), |_| Err(fault::bounds("close")));
            assert_eq!(count.get(), 0);
            let rest = if requested {
                let crate::sequence::Advance::Item(rest, 5) = sequence.next() else { panic!() };
                rest
            } else { sequence };
            assert_eq!(rest.close().unwrap_err().place(), "close");
            assert_eq!(count.get(), i32::from(requested));
        }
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
