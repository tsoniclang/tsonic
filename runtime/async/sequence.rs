// The sole owner pins the producer. Only a successful request returns it.
// A pending request owns the frame until it receives the answer or closes.
use crate::{Failure, task::{Delivery::{self, *}, close_context, closing}};
use std::cell::Cell;
use std::future::{Future, poll_fn};
use std::pin::Pin;
use std::ptr::NonNull;
use std::task::{Context, Poll, Waker};

use std::ops::ControlFlow::{self, Break, Continue};

// A direct producer owns only its arguments until the first request.
// No user instruction runs when the caller creates the sequence.
pub trait Walk: Sized {
    type Item;
    fn run(self, opened: bool, each: impl FnMut(Self::Item) -> ControlFlow<()>) -> Delivery<()>;
}

pub enum Direct<P> {
    Unopened(P),
    Ended(Result<(), Failure>),
}

impl<P: Walk> crate::TryRelease for Direct<P> {
    #[inline]
    fn try_release(self) -> Result<(), Failure> {
        match self {
            Self::Ended(result) => result,
            Self::Unopened(input) => match input.run(false, |_| unreachable!()) {
                Closed(result) => result,
                _ => unreachable!("unopened sequence did not close at Start"),
            },
        }
    }
}

impl<P: Walk> crate::Release for Direct<P> {
    #[inline]
    fn release(self) { crate::TryRelease::try_release(self).expect("infallible producer close"); }
}

// The producer sees only the decision to close. The consumer keeps any
// payload of its departure. The close result belongs to its checked end.
#[inline]
pub fn walk<P: Walk, B>(slot: &mut Option<Direct<P>>, mut each: impl FnMut(P::Item) -> ControlFlow<B>)
    -> Result<ControlFlow<B>, Failure>
{
    let Some(Direct::Unopened(input)) = slot.take() else { unreachable!("second traversal") };
    let mut exit = None;
    let result = input.run(true, |item| match each(item) {
        Continue(()) => Continue(()),
        Break(reason) => { exit = Some(reason); Break(()) }
    });
    match result {
        Delivered(()) => Ok(Continue(())),
        Failed(error) => Err(error),
        Closed(closed) => {
            *slot = Some(Direct::Ended(closed));
            Ok(Break(exit.expect("close without a consumer exit")))
        }
    }
}

#[test]
fn visitor_keeps_the_consumer_transfer_out_of_the_producer() {
    use crate::TryRelease;
    struct Pair;
    impl Walk for Pair {
        type Item = i32;
        fn run(self, opened: bool, mut each: impl FnMut(i32) -> ControlFlow<()>) -> Delivery<()> {
            if !opened { return Closed(Err(crate::fault::bounds("start"))); }
            for item in [1, 2] {
                if each(item).is_break() { return Closed(Err(crate::fault::bounds("yield"))); }
            }
            Delivered(())
        }
    }
    let mut slot = Some(Direct::Unopened(Pair));
    assert_eq!(slot.take().unwrap().try_release().unwrap_err().place(), "start");
    slot = Some(Direct::Unopened(Pair));
    let mut sum = 0;
    let outcome = walk(&mut slot, |value| { sum += value; Continue::<()>(()) });
    assert!(outcome.unwrap().is_continue());
    assert_eq!(sum, 3);
    assert!(slot.is_none());
    slot = Some(Direct::Unopened(Pair));
    let outcome = walk(&mut slot, |n| Break((n, crate::fault::bounds("body"))));
    let Break((n, error)) = outcome.unwrap() else { panic!() };
    assert_eq!((n, error.place()), (1, "body"));
    assert_eq!(slot.take().unwrap().try_release().unwrap_err().place(), "yield");
}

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

    #[inline]
    pub async fn start(&self) -> Delivery<()> {
        poll_fn(|cx| Poll::Ready(if closing(cx) { Closed(Ok(())) } else { Delivered(()) })).await
    }

    #[inline]
    pub fn give(&self, value: T, end: fn(T) -> Result<(), Failure>) -> impl Future<Output = Delivery<()>> + '_ {
        let mut initial = Some(value);
        poll_fn(move |cx| {
            let item = initial.take();
            let first = item.is_some();
            if first { self.ready().set(item); }
            if closing(cx) {
                return Poll::Ready(Closed(self.ready().take().map_or(Ok(()), end)));
            }
            if first { Poll::Pending } else { Poll::Ready(Delivered(())) }
        })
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

// One delivery protocol for caller storage and independently owned frames.
trait Producer<T>: Sized {
    fn resume(&mut self, cx: &mut Context<'_>) -> Poll<Delivery<()>>;
    fn claim(&self) -> Option<T>;
    fn transfer(&mut self) -> Self;
    fn finish(&mut self);

    #[inline]
    fn end(&mut self) -> Result<(), Failure> {
        let result = self.resume(&mut close_context());
        self.finish();
        match result {
            Poll::Ready(Closed(end)) => end,
            Poll::Ready(Failed(error)) => Err(error),
            Poll::Ready(Delivered(())) => Ok(()),
            Poll::Pending => panic!("producer suspended during close"),
        }
    }

    #[inline(always)]
    fn request<S>(&mut self, cx: &mut Context<'_>, wrap: fn(Self) -> S) -> Poll<Advance<S, T>> {
        if closing(cx) { return Poll::Ready(Advance::Closed(self.end())); }
        let answer = match self.resume(cx) {
            Poll::Pending => {
                // Only the producer can fill the cell and it is now paused.
                let Some(value) = self.claim() else { return Poll::Pending };
                return Poll::Ready(Advance::Item(wrap(self.transfer()), value));
            }
            Poll::Ready(Delivered(())) => Advance::Exhausted,
            Poll::Ready(Failed(error)) => Advance::Failed(error),
            Poll::Ready(Closed(_)) => unreachable!("close outside a closing poll"),
        };
        self.finish();
        Poll::Ready(answer)
    }
}

impl<T> Producer<T> for Owner<T> {
    fn resume(&mut self, cx: &mut Context<'_>) -> Poll<Delivery<()>> {
        let head = self.0.expect("request owns its producer");
        // The header pairs the allocation with the exact installed frame.
        unsafe { (head.as_ref().poll)(head, cx) }
    }

    fn claim(&self) -> Option<T> {
        let head = self.0.expect("request owns its producer");
        unsafe { head.as_ref() }.ready.take()
    }

    fn transfer(&mut self) -> Self { Self(self.0.take()) }

    fn finish(&mut self) {
        if let Some(head) = self.0.take() {
            // This allocation always carries its own monomorphized destructor.
            unsafe { (head.as_ref().free)(head) };
        }
    }
}

pub struct Local<'a, T, F, const WAITS: bool> {
    frame: Option<Pin<&'a mut Option<F>>>,
    ready: &'a Cell<Option<T>>,
}

/// # Safety
/// Keep Items in this instance of the producer until it finishes. Do not
/// poll the storage separately. As for sequence, close cannot suspend.
#[inline]
pub unsafe fn local<'a, T, F: Future<Output = Delivery<()>>, const WAITS: bool>(
    slot: &'a mut Pin<&mut Option<F>>, ready: &'a Cell<Option<T>>,
    build: impl FnOnce(Items<T>) -> F,
) -> Local<'a, T, F, WAITS> {
    slot.set(Some(build(Items(NonNull::from(ready)))));
    Local { frame: Some(slot.as_mut()), ready }
}

impl<T, F: Future<Output = Delivery<()>>, const W: bool> Producer<T> for Local<'_, T, F, W> {
    #[inline(always)]
    fn resume(&mut self, cx: &mut Context<'_>) -> Poll<Delivery<()>> {
        self.frame.as_mut().unwrap().as_mut().as_pin_mut().unwrap().poll(cx)
    }

    fn claim(&self) -> Option<T> { self.ready.take() }

    fn transfer(&mut self) -> Self { Self { frame: self.frame.take(), ready: self.ready } }

    fn finish(&mut self) { self.frame.take().unwrap().set(None); }
}

impl<T, F: Future<Output = Delivery<()>>> Local<'_, T, F, false> {
    #[inline(always)]
    pub fn next(mut self) -> Advance<Self, T> {
        let Poll::Ready(result) = self.request(&mut Context::from_waker(Waker::noop()), |v| v) else {
            panic!("synchronous producer waited without yielding");
        };
        result
    }
}

impl<T, F: Future<Output = Delivery<()>>> Local<'_, T, F, true> {
    pub async fn next(mut self) -> Advance<Self, T> {
        poll_fn(|cx| self.request(cx, |v| v)).await
    }
}

impl<T, F: Future<Output = Delivery<()>>, const W: bool> Local<'_, T, F, W> {
    pub fn close(mut self) -> Result<(), Failure> { self.end() }
}

impl<T, F: Future<Output = Delivery<()>>, const W: bool> crate::Release for Local<'_, T, F, W> {
    fn release(self) { self.close().expect("infallible producer close"); }
}

impl<T, F: Future<Output = Delivery<()>>, const W: bool> crate::TryRelease for Local<'_, T, F, W> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}

impl<T> Drop for Owner<T> {
    fn drop(&mut self) {
        if self.0.is_none() { return; }
        if std::thread::panicking() { return self.finish(); }
        if let Err(error) = self.end() { crate::start::unhandled(error); }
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
    #[inline(always)]
    pub fn next(mut self) -> Advance<Self, T> {
        let Poll::Ready(result) = self.0.request(&mut Context::from_waker(Waker::noop()), Self) else {
            panic!("synchronous producer waited without yielding");
        };
        result
    }

    pub fn close(mut self) -> Result<(), Failure> { self.0.end() }
}

impl<T> AsyncSequence<T> {
    pub async fn next(mut self) -> Advance<Self, T> {
        poll_fn(|cx| self.0.request(cx, Self)).await
    }

    pub fn close(mut self) -> Result<(), Failure> { self.0.end() }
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
    fn contained_producer_uses_the_callers_storage_and_checked_close() {
        let events = Cell::new(0);
        let seen = &events;
        let cell = Cell::new(None);
        let mut slot = std::pin::pin!(None);
        for count in 0..=2 {
            events.set(0);
            let stream = unsafe { local::<_, _, false>(&mut slot, &cell, |items| async move {
                if let Closed(end) = items.start().await {
                    seen.set(1);
                    return Closed(end);
                }
                seen.set(2);
                if let Closed(end) = items.give(7, |_| panic!("already claimed")).await {
                    end.unwrap();
                    seen.set(3);
                    return Closed(Err(crate::fault::bounds("close")));
                }
                seen.set(4);
                Delivered(())
            }) };
            assert_eq!(events.get(), 0);
            if count == 0 {
                stream.close().unwrap();
                assert_eq!(events.get(), 1);
            } else {
                let Advance::Item(rest, 7) = stream.next() else { panic!() };
                assert_eq!(events.get(), 2);
                if count == 1 {
                    assert_eq!(rest.close().unwrap_err().place(), "close");
                    assert_eq!(events.get(), 3);
                } else {
                    assert!(matches!(rest.next(), Advance::Exhausted));
                    assert_eq!(events.get(), 4);
                }
            }
            assert!(slot.is_none());
            assert!(cell.take().is_none());
        }
    }

    #[test]
    fn contained_request_closes_while_waiting() {
        let cell = Cell::new(None);
        let mut slot = std::pin::pin!(None);
        {
            let stream = unsafe { local::<u32, _, true>(&mut slot, &cell, |items| async move {
                if let Closed(end) = items.start().await { return Closed(end); }
                poll_fn(|cx| if closing(cx) {
                    Poll::Ready(Closed(Err(crate::fault::bounds("pending"))))
                } else { Poll::Pending }).await
            }) };
            let mut advance = std::pin::pin!(stream.next());
            assert!(advance.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending());
            let Poll::Ready(Advance::Closed(Err(error))) = advance.poll(&mut close_context()) else { panic!() };
            assert_eq!(error.place(), "pending");
        }
        assert!(slot.is_none());
    }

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
    fn close_on_first_poll_ends_only_the_offered_item() {
        let cell = Cell::new(None);
        let items = Items(NonNull::from(&cell));
        let offer = std::pin::pin!(items.give(4, |item| {
            assert_eq!(item, 4);
            Err(crate::fault::bounds("first"))
        }));
        assert_eq!(cell.get(), None);
        let Poll::Ready(Closed(Err(e))) = offer.poll(&mut close_context()) else { panic!() };
        assert_eq!(e.place(), "first");
        assert_eq!(cell.get(), None);
    }

    #[test]
    fn claimed_offer_resumes_or_closes_without_another_end() {
        for close in [false, true] {
            let cell = Cell::new(None);
            let items = Items(NonNull::from(&cell));
            let mut offer = std::pin::pin!(items.give(8, |_| panic!("already claimed")));
            let mut normal = Context::from_waker(Waker::noop());
            assert!(offer.as_mut().poll(&mut normal).is_pending());
            assert_eq!(cell.take(), Some(8));
            if close {
                assert!(matches!(offer.poll(&mut close_context()), Poll::Ready(Closed(Ok(())))));
            } else {
                assert!(matches!(offer.poll(&mut normal), Poll::Ready(Delivered(()))));
            }
            assert_eq!(cell.get(), None);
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
