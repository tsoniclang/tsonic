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

use std::{future::Future, mem::ManuallyDrop, pin::Pin, task::{Context, Poll}};

struct Guarded<F>(ManuallyDrop<F>);

impl<F: Future> Future for Guarded<F> {
    type Output = Result<F::Output, crate::Failure>;

    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if crate::task::closing() { return Poll::Ready(Err(crate::Failure::close())); }
        // The inner future is pinned until drop, including on cancellation.
        let inner = unsafe { self.map_unchecked_mut(|wrapper| &mut *wrapper.0) };
        native(|| inner.poll(cx)).map(Ok)
    }
}

impl<F> Drop for Guarded<F> {
    fn drop(&mut self) {
        // Drop in place exactly once under the same panic policy as poll.
        native(|| unsafe { ManuallyDrop::drop(&mut self.0) });
    }
}

pub fn native_future<F: Future>(future: F) -> impl Future<Output = Result<F::Output, crate::Failure>> {
    Guarded(ManuallyDrop::new(future))
}

// Only owned iterators can cross this boundary. The frame owns the
// iterator until exhaustion or close, including before the first next.
pub fn native_iterator<I, T>(iterator: I, convert: fn(I::Item) -> T) -> crate::sequence::Sequence<T>
where
    I: Iterator + 'static,
    T: 'static,
{
    let mut guard = Guarded(ManuallyDrop::new(iterator));
    // Items remains in this frame and give is its only suspension.
    unsafe {
        crate::sequence::sequence(move |items| async move {
            items.check()?;
            while let Some(value) = native(|| guard.0.next()) {
                items.give(native(|| convert(value))).await?;
            }
            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closing_drops_the_native_future_without_polling() {
        use std::task::Waker;
        let dropped = std::cell::Cell::new(false);
        struct Mark<'a>(&'a std::cell::Cell<bool>);
        impl Drop for Mark<'_> {
            fn drop(&mut self) { self.0.set(true); }
        }
        {
            let marker = Mark(&dropped);
            let mut future = std::pin::pin!(native_future(async move {
                drop(marker);
                panic!("polled during close");
            }));
            let mut cx = Context::from_waker(Waker::noop());
            let result = crate::task::close_poll(|| future.as_mut().poll(&mut cx));
            assert!(matches!(result, Poll::Ready(Err(error)) if error.closing));
        }
        assert!(dropped.get());
    }

    #[test]
    fn iterator_steps_only_when_requested() {
        let count = std::rc::Rc::new(std::cell::Cell::new(0));
        let steps = count.clone();
        let iter = (0..10).inspect(move |_| steps.set(steps.get() + 1));
        let mut sequence = native_iterator(iter, |item| item + 5);
        assert_eq!(count.get(), 0);
        assert_eq!(sequence.next().unwrap(), Some(5));
        sequence.close().unwrap();
        assert_eq!(count.get(), 1);
    }

    #[test]
    fn ordinary_errors_cross_the_boundary() {
        assert_eq!(native(|| Err::<(), i32>(3)), Err(3));
        assert_eq!(native(|| String::from("ok")), "ok");
    }
}
