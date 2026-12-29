#![forbid(unsafe_code)]

use crate::{Failure, turns::{Loop, Runnable, Waiter}};
use std::cell::RefCell;
use std::future::{Future, poll_fn};
use std::pin::Pin;
use std::rc::{Rc, Weak};
use std::sync::LazyLock;
use std::task::{Context, Poll, Waker};

#[derive(Debug)]
pub enum Delivery<T> {
    Delivered(T),
    Failed(Failure),
    Closed(Result<(), Failure>),
}
use Delivery::*;

impl<T> From<Result<T, Failure>> for Delivery<T> {
    fn from(value: Result<T, Failure>) -> Self {
        match value { Ok(value) => Delivered(value), Err(error) => Failed(error) }
    }
}

impl<T> Delivery<T> {
    // An unobserved execution error is not an error from closing the
    // stored task. The background listener and pending close use end.
    fn discard(self, release: fn(T) -> Result<(), Failure>) -> Result<(), Failure> {
        match self {
            Failed(_) => Ok(()),
            other => other.end(release),
        }
    }

    fn end(self, release: fn(T) -> Result<(), Failure>) -> Result<(), Failure> {
        match self {
            Delivered(value) => release(value),
            Failed(error) => Err(error),
            Closed(result) => result,
        }
    }
}

// Only the closing poll borrows this exact waker. Native code never receives
// it. A fresh task started during cleanup always gets its own normal context.
static CLOSE: LazyLock<Waker> = LazyLock::new(|| Waker::noop().clone());

#[inline]
pub fn closing(cx: &Context<'_>) -> bool {
    std::ptr::eq(cx.waker(), &*CLOSE)
}

pub(crate) fn close_context() -> Context<'static> {
    Context::from_waker(&CLOSE)
}

pub fn close_frame<T>(
    frame: Pin<&mut impl Future<Output = Delivery<T>>>,
    release: fn(T) -> Result<(), Failure>,
) -> Result<(), Failure> {
    match frame.poll(&mut close_context()) {
        Poll::Ready(result) => result.end(release),
        Poll::Pending => panic!("task suspended during close"),
    }
}

// The caller has pinned this unique, contained maker. Its first poll uses
// the parent waker and occurs at Call, even if the use is a later Await.
pub struct Local<'a, F, T> {
    frame: Pin<&'a mut F>,
    result: Option<Delivery<T>>,
    release: fn(T) -> Result<(), Failure>,
}

pub async fn local<'a, F: Future<Output = Delivery<T>>, T>(
    slot: &'a mut Pin<&mut Option<F>>, future: F, release: fn(T) -> Result<(), Failure>,
) -> Local<'a, F, T> {
    slot.set(Some(future));
    let mut frame = slot.as_mut().as_pin_mut().expect("installed local task");
    let result = poll_fn(|cx| {
        // A new activation started by a finalizer is not being closed.
        if closing(cx) { Poll::Ready(frame.as_mut().poll(&mut Context::from_waker(Waker::noop()))) }
        else { Poll::Ready(frame.as_mut().poll(cx)) }
    }).await;
    Local { frame, result: match result { Poll::Ready(v) => Some(v), Poll::Pending => None }, release }
}

impl<F: Future<Output = Delivery<T>>, T> Local<'_, F, T> {
    fn finish(&mut self) -> Result<(), Failure> {
        match self.result.take() {
            Some(answer) => answer.discard(self.release),
            None => close_frame(self.frame.as_mut(), self.release),
        }
    }

    pub fn close(mut self) -> Result<(), Failure> { self.finish() }

    pub async fn wait(mut self) -> Delivery<T> {
        let mut started = true;
        poll_fn(|cx| {
            if closing(cx) { return Poll::Ready(Closed(self.finish())); }
            if let Some(answer) = self.result.take() { return Poll::Ready(answer); }
            if std::mem::take(&mut started) { return Poll::Pending; }
            self.frame.as_mut().poll(cx)
        }).await
    }
}

impl<F: Future<Output = Delivery<T>>, T> crate::Release for Local<'_, F, T> {
    fn release(self) { self.close().expect("infallible task close"); }
}

impl<F: Future<Output = Delivery<T>>, T> crate::TryRelease for Local<'_, F, T> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}

struct Frame<F: Future, C, T> {
    future: RefCell<Option<Pin<Box<F>>>>,
    output: RefCell<Option<F::Output>>,
    waiter: RefCell<Option<Waiter>>,
    convert: C,
    release: fn(T) -> Result<(), Failure>,
}

trait Producer<T>: Runnable {
    fn take(&self) -> Option<Delivery<T>>;
    fn close(&self) -> Result<(), Failure>;
    fn listen(&self, waiter: Waiter);
}

impl<F, C, T, U> Producer<T> for Frame<F, C, T>
where F: Future<Output = Delivery<U>>, C: Fn(U) -> Delivery<T> {
    fn take(&self) -> Option<Delivery<T>> {
        self.output.take().map(|answer| match answer {
            Delivered(value) => crate::native(|| (self.convert)(value)),
            Failed(error) => Failed(error),
            Closed(result) => Closed(result),
        })
    }

    fn close(&self) -> Result<(), Failure> {
        match self.take() {
            Some(answer) => answer.discard(self.release),
            None => self.finish(),
        }
    }

    fn listen(&self, waiter: Waiter) { self.waiter.replace(Some(waiter)); }
}

impl<F, C, T, U> Runnable for Frame<F, C, T>
where F: Future<Output = Delivery<U>>, C: Fn(U) -> Delivery<T> {
    fn step(&self, cx: &mut Context<'_>) -> bool {
        let mut slot = self.future.borrow_mut();
        let Some(future) = slot.as_mut() else { return true };
        let Poll::Ready(result) = future.as_mut().poll(cx) else { return false };
        *slot = None;
        self.output.replace(Some(result));
        if let Some(waiter) = self.waiter.take() { waiter.wake(); }
        true
    }

    fn finish(&self) -> Result<(), Failure> {
        self.waiter.take();
        assert!(self.step(&mut close_context()), "task suspended during close");
        self.take().expect("unclaimed task result").end(self.release)
    }
}

pub struct Task<T: 'static> {
    turns: Weak<Loop>,
    id: usize,
    frame: Option<Rc<dyn Producer<T>>>,
}

pub fn begin<T: 'static>(
    future: impl Future<Output = Delivery<T>> + 'static,
    release: fn(T) -> Result<(), Failure>,
    place: &'static str,
) -> Result<Task<T>, Failure> {
    begin_with(future, Delivered, release, place)
}

// A provider can finish early. Keep its raw answer until delivery or disposal.
pub fn begin_with<T: 'static, U: 'static>(
    future: impl Future<Output = Delivery<U>> + 'static,
    convert: impl Fn(U) -> Delivery<T> + 'static,
    release: fn(T) -> Result<(), Failure>,
    place: &'static str,
) -> Result<Task<T>, Failure> {
    let turns = Loop::current(place)?;
    let frame = Rc::new(Frame {
        future: RefCell::new(Some(Box::pin(future))),
        output: RefCell::new(None),
        waiter: RefCell::new(None),
        convert,
        release,
    });
    let id = turns.register(frame.clone());
    Ok(Task { turns: Rc::downgrade(&turns), id, frame: Some(frame) })
}

impl<T> Task<T> {
    pub async fn wait(mut self) -> Delivery<T> {
        poll_fn(|cx| {
            if closing(cx) { return Poll::Ready(Closed(self.finish())); }
            let frame = self.frame.as_ref().unwrap();
            if let Some(result) = frame.take() {
                self.frame = None;
                Poll::Ready(result)
            } else {
                let turns = self.turns.upgrade().expect("task wait requires its owning loop");
                frame.listen(turns.waiter(cx));
                Poll::Pending
            }
        }).await
    }

    pub fn background(mut self, place: &'static str) -> Result<(), Failure> {
        let turns = Loop::current(place)?;
        if !self.turns.ptr_eq(&Rc::downgrade(&turns)) {
            return Err(Failure::new(crate::Text::literal("Task belongs to another loop"), place));
        }
        turns.detach(self.id, self.frame.take().unwrap());
        Ok(())
    }

    fn finish(&mut self) -> Result<(), Failure> {
        let Some(frame) = self.frame.take() else { return Ok(()) };
        if let Some(turns) = self.turns.upgrade() { turns.forget(self.id); }
        frame.close()
    }

    pub fn close(mut self) -> Result<(), Failure> { self.finish() }
}

impl<T> Drop for Task<T> {
    fn drop(&mut self) {
        if let Err(error) = self.finish() { crate::start::unhandled(error); }
    }
}

impl<T> crate::Release for Task<T> {
    fn release(self) { self.close().expect("infallible task close"); }
}

impl<T> crate::TryRelease for Task<T> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::turns::drive;
    use std::cell::Cell;

    #[test]
    fn local_waiter_preserves_a_combinators_distinct_waker() {
        drive(poll_fn(|cx| {
            let owner = Loop::current("test").unwrap();
            assert!(matches!(owner.waiter(cx), Waiter::Local(_, 0)));
            let other = Context::from_waker(Waker::noop());
            assert!(matches!(owner.waiter(&other), Waiter::Other(_)));
            assert!(!closing(&other));
            Poll::Ready(Ok(()))
        })).unwrap();
    }

    #[test]
    fn eager_and_background() {
        let seen = Rc::new(Cell::new(0));
        let events = seen.clone();
        drive(async {
            let task = begin(
                async move {
                    events.set(1);
                    let mut first = true;
                    poll_fn(|cx| {
                        if std::mem::take(&mut first) {
                            cx.waker().wake_by_ref();
                            Poll::Pending
                        } else {
                            Poll::Ready(())
                        }
                    }).await;
                    events.set(2);
                    Delivered(())
                }, |_| Ok(()), "test",
            )?;
            assert_eq!(seen.get(), 1);
            task.background("test")
        }).unwrap();
        assert_eq!(seen.get(), 2);
    }

    #[test]
    fn close_selects_only_the_pending_frame_and_consumes_its_error() {
        drive(async {
            let pending = begin(poll_fn(|cx| {
                if !closing(cx) { return Poll::Pending; }
                let nested = begin(poll_fn(|inner| {
                    assert!(!closing(inner));
                    Poll::Ready(Delivered(8))
                }), |_| panic!("answer claimed"), "nested").unwrap();
                let mut ordinary = Context::from_waker(Waker::noop());
                assert!(matches!(std::pin::pin!(nested.wait()).poll(&mut ordinary), Poll::Ready(Delivered(8))));
                Poll::Ready(Closed(Err(crate::fault::bounds("child"))))
            }), |_: ()| Ok(()), "call")?;
            let mut frame = std::pin::pin!(pending.wait());
            assert!(frame.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending());
            let Poll::Ready(Closed(Err(e))) = frame.as_mut().poll(&mut close_context()) else { panic!() };
            assert_eq!(e.place(), "child");
            Ok(())
        }).unwrap();
    }

    #[test]
    fn stored_failure_is_observed_only_by_a_wait() {
        let fail = || async { Failed::<i32>(crate::fault::bounds("execution")) };
        drive(async {
            begin(fail(), |_| panic!(), "call")?.close()?;
            let observed = begin(fail(), |_| panic!(), "call")?.wait().await;
            assert!(matches!(observed, Failed(e) if e.place() == "execution"));
            let mut slot = std::pin::pin!(None);
            local(&mut slot, fail(), |_| panic!()).await.close()?;
            let observed = local(&mut slot, fail(), |_| panic!()).await.wait().await;
            assert!(matches!(observed, Failed(e) if e.place() == "execution"));
            Ok(())
        }).unwrap();
    }

    #[test]
    fn four_foreign_wakers_race_one_close_and_cannot_resume_it() {
        let polls = Rc::new(Cell::new((0, 0)));
        let observed = polls.clone();
        drive(async move {
            let waker = Rc::new(RefCell::new(None));
            let published = waker.clone();
            let task = begin(poll_fn(move |cx| {
                let (ordinary, ends) = observed.get();
                if closing(cx) {
                    observed.set((ordinary, ends + 1));
                    return Poll::Ready(Closed(Ok(())));
                }
                observed.set((ordinary + 1, ends));
                published.replace(Some(cx.waker().clone()));
                Poll::Pending
            }), |_: ()| Ok(()), "race")?;
            let barrier = std::sync::Barrier::new(5);
            std::thread::scope(|threads| {
                for _ in 0..4 {
                    let gate = &barrier;
                    let token = waker.borrow().as_ref().unwrap().clone();
                    threads.spawn(move || {
                        gate.wait();
                        token.wake_by_ref();
                        gate.wait();
                        token.wake();
                    });
                }
                barrier.wait();
                let ended = task.close();
                barrier.wait();
                ended
            })?;
            // Drain the inbox before the root ends, including stale wake ids.
            let mut first = true;
            poll_fn(|cx| {
                if std::mem::take(&mut first) {
                    cx.waker().wake_by_ref();
                    Poll::Pending
                } else { Poll::Ready(Ok(())) }
            }).await
        }).unwrap();
        assert_eq!(polls.get(), (1, 1));
    }

    #[test]
    fn unread_value_ends_once_before_a_queued_wake() {
        let ended = Rc::new(Cell::new(0));
        drive(async {
            let value = ended.clone();
            let task = begin(poll_fn(move |cx| {
                cx.waker().wake_by_ref();
                Poll::Ready(Delivered(value.clone()))
            }), |v| {
                v.set(v.get() + 1);
                Err(crate::fault::bounds("unread"))
            }, "begin")?;
            assert_eq!(task.close().unwrap_err().place(), "unread");
            let task = begin(async { Delivered(9) }, |_| panic!(), "test")?;
            assert!(matches!(task.wait().await, Delivered(9)));
            Ok(())
        }).unwrap();
        assert_eq!(ended.get(), 1);
    }

    #[test]
    fn local_child_retains_the_parent_wake_until_the_second_poll() {
        let polls = Cell::new(0);
        drive(async {
            let future = poll_fn(|cx| {
                polls.set(polls.get() + 1);
                if polls.get() == 1 {
                    cx.waker().wake_by_ref();
                    Poll::Pending
                } else { Poll::Ready(Delivered(6)) }
            });
            let mut slot = std::pin::pin!(None);
            let task = local(&mut slot, future, |_| panic!()).await;
            assert_eq!(polls.get(), 1);
            assert!(matches!(task.wait().await, Delivered(6)));
            Ok(())
        }).unwrap();
        assert_eq!(polls.get(), 2);
    }

    #[test]
    fn local_frame_polls_at_call_and_reuses_the_result() {
        let polls = Cell::new(0);
        drive(async {
            let future = poll_fn(|_| {
                polls.set(polls.get() + 1);
                Poll::Ready(Delivered(12))
            });
            let mut slot = std::pin::pin!(None);
            let task = local(&mut slot, future, |_| panic!()).await;
            assert_eq!(polls.get(), 1);
            assert!(matches!(task.wait().await, Delivered(12)));
            let pending = poll_fn(|cx| {
                if closing(cx) { Poll::Ready(Closed(Err(crate::fault::bounds("local")))) }
                else { Poll::Pending }
            });
            let mut slot = std::pin::pin!(None);
            let task = local(&mut slot, pending, |_: ()| panic!()).await;
            assert_eq!(task.close().unwrap_err().place(), "local");
            Ok(())
        }).unwrap();
        assert_eq!(polls.get(), 1);
    }
}
// A cloned Waker shares only the Send action. No reference to the
// owner-local future or executor crosses the thread boundary.
struct Signal<A> {
    action: std::sync::Mutex<Option<A>>,
    post: fn(&A),
}

impl<A: Send + 'static> std::task::Wake for Signal<A> {
    fn wake(self: std::sync::Arc<Self>) { self.wake_by_ref(); }

    fn wake_by_ref(self: &std::sync::Arc<Self>) {
        let state = self.action.lock().unwrap();
        if let Some(action) = state.as_ref() { (self.post)(action); }
    }
}

pub struct WakeRight<A: Send + 'static>(std::sync::Arc<Signal<A>>);

impl<A: Send + 'static> WakeRight<A> {
    pub fn new(action: A, post: fn(&A)) -> Self {
        Self(std::sync::Arc::new(Signal { action: std::sync::Mutex::new(Some(action)), post }))
    }

    pub fn waker(&self) -> Waker { Waker::from(self.0.clone()) }

    // Synchronize with a post already in progress, then return the
    // action for its checked end on the owner, outside the lock.
    pub fn revoke(self) -> A {
        self.0.action.lock().unwrap().take().expect("one wake right per frame")
    }
}

#[cfg(test)]
mod notifications {
    use super::*;
    use std::cell::Cell;
    use std::thread;

    #[test]
    fn send_without_sync_and_a_late_waker_after_retirement() {
        let owner = WakeRight::new(Cell::new(0), |calls| calls.set(calls.get() + 1));
        let stale = owner.waker();
        thread::scope(|threads| {
            for _ in 0..4 {
                let signal = owner.waker();
                threads.spawn(move || {
                    signal.wake_by_ref();
                    signal.wake();
                });
            }
        });
        let calls = owner.revoke();
        stale.wake();
        assert_eq!(calls.get(), 8);
    }

    #[test]
    fn a_post_can_race_retirement_but_cannot_cross_it() {
        use std::sync::{Arc, Barrier, atomic::{AtomicUsize, Ordering::SeqCst}};
        let gate = Arc::new(Barrier::new(5));
        let count = Arc::new(AtomicUsize::new(0));
        let owner = WakeRight::new(count.clone(), |n| { n.fetch_add(1, SeqCst); });
        thread::scope(|threads| {
            for _ in 0..4 {
                let gate = gate.clone();
                let signal = owner.waker();
                threads.spawn(move || {
                    gate.wait();
                    signal.wake_by_ref();
                    gate.wait();
                    signal.wake();
                });
            }
            gate.wait();
            let retired = owner.revoke();
            let seen = retired.load(SeqCst);
            gate.wait();
            assert_eq!(count.load(SeqCst), seen);
            assert_eq!(Arc::strong_count(&count), 2);
        });
        assert_eq!(Arc::strong_count(&count), 1);
    }
}
