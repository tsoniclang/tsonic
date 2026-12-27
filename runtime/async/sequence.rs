// The sole owner pins the producer. Only a successful request returns it.
// A pending request owns the frame until it receives the answer or closes.
use crate::{Failure, task::{Delivery::{self, *}, close_context, closing}};
use std::cell::Cell;
use std::future::{Future, poll_fn};
use std::pin::Pin;
use std::ptr::NonNull;
use std::task::{Context, Poll, Waker};

pub enum Advance<S, T> {
    Item(S, T),
    Exhausted,
    Failed(Failure),
    Closed(Result<(), Failure>),
}

pub struct Items<T>(NonNull<Cell<Option<T>>>);

impl<T> Items<T> {
    fn ready(&self) -> &Cell<Option<T>> {
        // The sole handle is confined to the frame paired with this header.
        unsafe { self.0.as_ref() }
    }

    pub async fn start(&self) -> Delivery<()> {
        poll_fn(|cx| Poll::Ready(if closing(cx) { Closed(Ok(())) } else { Delivered(()) })).await
    }

    pub async fn give(&self, value: T, end: fn(T) -> Result<(), Failure>) -> Delivery<()> {
        self.ready().set(Some(value));
        let mut first = true;
        poll_fn(|cx| {
            if closing(cx) {
                return Poll::Ready(Closed(self.ready().take().map_or(Ok(()), end)));
            }
            if std::mem::take(&mut first) { Poll::Pending } else { Poll::Ready(Delivered(())) }
        }).await
    }
}

#[repr(C)]
struct Head<T> {
    ready: Cell<Option<T>>,
    poll: unsafe fn(NonNull<Head<T>>, &mut Context<'_>) -> Poll<Delivery<()>>,
    free: unsafe fn(NonNull<Head<T>>),
}

#[repr(C)]
struct Block<T, F> {
    head: Head<T>,
    frame: Option<F>,
}

unsafe fn step<T, F: Future<Output = Delivery<()>>>(
    head: NonNull<Head<T>>, cx: &mut Context<'_>,
) -> Poll<Delivery<()>> {
    // repr(C) puts the header first. Project only the disjoint frame.
    // The owner never moves the installed frame, even while closing it.
    let block = head.cast::<Block<T, F>>().as_ptr();
    let frame = unsafe { Pin::new_unchecked(&mut (*block).frame) };
    frame.as_pin_mut().expect("producer installed").poll(cx)
}

unsafe fn free<T, F>(head: NonNull<Head<T>>) {
    // No other handle survives. Drop the frame in its original allocation.
    unsafe { drop(Box::from_raw(head.cast::<Block<T, F>>().as_ptr())) }
}

struct Owner<T>(Option<NonNull<Head<T>>>);

impl<T> Owner<T> {
    fn finish(&mut self) {
        if let Some(head) = self.0.take() {
            // This allocation always carries its own monomorphized destructor.
            unsafe { (head.as_ref().free)(head) };
        }
    }

    fn close(&mut self) -> Result<(), Failure> {
        let Some(head) = self.0 else { return Ok(()) };
        // The handle stays unique until finish. No ordinary delivery follows.
        let result = unsafe { (head.as_ref().poll)(head, &mut close_context()) };
        self.finish();
        match result {
            Poll::Ready(Closed(end)) => end,
            Poll::Ready(Failed(error)) => Err(error),
            Poll::Ready(Delivered(())) => Ok(()),
            Poll::Pending => panic!("producer suspended during close"),
        }
    }

    fn request<S>(&mut self, cx: &mut Context<'_>, wrap: fn(Self) -> S) -> Poll<Advance<S, T>> {
        if closing(cx) { return Poll::Ready(Advance::Closed(self.close())); }
        let head = self.0.expect("request owns its producer");
        // The header pairs the allocation with the exact installed frame.
        let outcome = unsafe { (head.as_ref().poll)(head, cx) };
        let answer = match outcome {
            Poll::Pending => {
                // Only the producer can fill the cell and it is now paused.
                let Some(value) = (unsafe { head.as_ref() }).ready.take() else { return Poll::Pending };
                return Poll::Ready(Advance::Item(wrap(Self(self.0.take())), value));
            }
            Poll::Ready(Delivered(())) => Advance::Exhausted,
            Poll::Ready(Failed(error)) => Advance::Failed(error),
            Poll::Ready(Closed(_)) => unreachable!("close outside a closing poll"),
        };
        self.finish();
        Poll::Ready(answer)
    }
}

impl<T> Drop for Owner<T> {
    fn drop(&mut self) {
        if std::thread::panicking() { return self.finish(); }
        if let Err(error) = self.close() { crate::start::unhandled(error); }
    }
}

fn make<T, F: Future<Output = Delivery<()>>>(build: impl FnOnce(Items<T>) -> F) -> Owner<T> {
    let head = Head { ready: Cell::new(None), poll: step::<T, F>, free: free::<T, F> };
    let raw = Box::into_raw(Box::new(Block::<T, F> { head, frame: None }));
    // Keep the allocation under the owner's unwind guard from here on.
    let owner = Owner(NonNull::new(raw).map(NonNull::cast));
    // Expose only the item cell. Install the disjoint frame before any
    // poll without reborrowing the whole allocation.
    let items = Items(NonNull::new(unsafe { &raw mut (*raw).head.ready }).unwrap());
    let frame = build(items);
    unsafe { (*raw).frame = Some(frame) };
    owner
}

pub struct Sequence<T>(Owner<T>);
pub struct AsyncSequence<T>(Owner<T>);

/// # Safety
/// Keep Items exclusively inside the returned frame. All backing must
/// outlive the sequence. Enter through start and suspend only at give.
/// On close, complete the selected cleanup synchronously.
pub unsafe fn sequence<T, F: Future<Output = Delivery<()>>>(
    build: impl FnOnce(Items<T>) -> F,
) -> Sequence<T> { Sequence(make(build)) }

/// # Safety
/// As for sequence. Each asynchronous wait must additionally accept a
/// close poll and end its outstanding work before returning Closed.
pub unsafe fn async_sequence<T, F: Future<Output = Delivery<()>>>(
    build: impl FnOnce(Items<T>) -> F,
) -> AsyncSequence<T> { AsyncSequence(make(build)) }

impl<T> Sequence<T> {
    pub fn next(mut self) -> Advance<Self, T> {
        let Poll::Ready(result) = self.0.request(&mut Context::from_waker(Waker::noop()), Self) else {
            panic!("synchronous producer waited without yielding");
        };
        result
    }

    pub fn close(mut self) -> Result<(), Failure> { self.0.close() }
}

impl<T> AsyncSequence<T> {
    pub async fn next(mut self) -> Advance<Self, T> {
        poll_fn(|cx| self.0.request(cx, Self)).await
    }

    pub fn close(mut self) -> Result<(), Failure> { self.0.close() }
}

impl<T> crate::Release for Sequence<T> {
    fn release(self) { self.close().expect("infallible sequence close"); }
}

impl<T> crate::Release for AsyncSequence<T> {
    fn release(self) { self.close().expect("infallible async sequence close"); }
}

impl<T> crate::TryRelease for Sequence<T> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}

impl<T> crate::TryRelease for AsyncSequence<T> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unopened_and_claimed_inputs_close_once_after_move() {
        fn pass<T>(s: Sequence<T>) -> Sequence<T> { s }
        for started in [false, true] {
            let seen = &Cell::new(0);
            let stream = unsafe {
                sequence(|items| async move {
                    if let Closed(end) = items.start().await {
                        seen.set(10);
                        return Closed(end);
                    }
                    seen.set(1);
                    let answer = items.give(7, |_| panic!("claimed item")).await;
                    seen.set(seen.get() + 10);
                    answer
                })
            };
            assert_eq!(seen.get(), 0);
            let stream = pass(stream);
            let rest = if started {
                let Advance::Item(rest, 7) = stream.next() else { panic!() };
                rest
            } else { stream };
            rest.close().unwrap();
            assert_eq!(seen.get(), if started { 11 } else { 10 });
        }
    }

    #[test]
    fn unread_item_is_taken_before_its_end_fails() {
        let cell = Cell::new(None);
        // This test polls the producer without performing the handoff.
        let items = Items(NonNull::from(&cell));
        let mut yield_once = std::pin::pin!(items.give(7, |value| {
            assert_eq!(value, 7);
            Err(crate::fault::bounds("item"))
        }));
        assert!(yield_once.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending());
        let Poll::Ready(Closed(Err(e))) = yield_once.poll(&mut close_context()) else { panic!() };
        assert_eq!(e.place(), "item");
        assert_eq!(cell.take(), None);
    }

    #[test]
    fn async_stream_exhausts_once() {
        let stream = unsafe {
            async_sequence(|items| async move {
                if let Closed(end) = items.start().await { return Closed(end); }
                items.give("word", |_| Ok(())).await
            })
        };
        crate::turns::drive(async {
            let Advance::Item(rest, "word") = stream.next().await else { panic!() };
            assert!(matches!(rest.next().await, Advance::Exhausted));
            Ok(())
        }).unwrap();
    }

    #[test]
    fn close_bypasses_the_suspended_handler_but_next_can_fail() {
        for closing in [true, false] {
            let stream = unsafe { sequence(|items| async move {
                if let Closed(end) = items.start().await { return Closed(end); }
                match items.give(1, |_| Ok(())).await {
                    Closed(_) => Closed(Err(crate::fault::bounds("finally"))),
                    Delivered(()) => Failed(crate::fault::bounds("next")),
                    Failed(_) => unreachable!(),
                }
            }) };
            let Advance::Item(rest, 1) = stream.next() else { panic!() };
            if closing {
                assert_eq!(rest.close().unwrap_err().place(), "finally");
            } else {
                let Advance::Failed(e) = rest.next() else { panic!() };
                assert_eq!(e.place(), "next");
            }
        }
    }

    #[test]
    fn pending_advance_ends_child_then_owner_and_keeps_last_failure() {
        for fails in [false, true] {
            let calls = std::rc::Rc::new(std::cell::RefCell::new(Vec::new()));
            let trace = calls.clone();
            crate::turns::drive(async {
                let stream = unsafe { async_sequence::<i32, _>(|items| async move {
                    if let Closed(end) = items.start().await { return Closed(end); }
                    let child = trace.clone();
                    let task = crate::task::begin(poll_fn(move |cx| {
                        if !closing(cx) { return Poll::Pending; }
                        child.borrow_mut().push("child");
                        Poll::Ready(Closed(Err(crate::fault::bounds("child"))))
                    }), |_: ()| Ok(()), "start").unwrap();
                    let Closed(mut end) = task.wait().await else { panic!() };
                    trace.borrow_mut().push("owner");
                    if fails { crate::remember(&mut end, Err(crate::fault::bounds("owner"))); }
                    Closed(end)
                }) };
                let mut advance = std::pin::pin!(stream.next());
                assert!(advance.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending());
                let Poll::Ready(Advance::Closed(Err(error))) = advance.poll(&mut close_context()) else { panic!() };
                assert_eq!(error.place(), if fails { "owner" } else { "child" });
                Ok(())
            }).unwrap();
            assert_eq!(*calls.borrow(), ["child", "owner"]);
        }
    }
}
