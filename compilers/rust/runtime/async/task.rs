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
    frame: Pin<&mut (impl Future<Output = Delivery<T>> + ?Sized)>,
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

struct Host<T: 'static> {
    turns: Weak<Loop>,
    id: usize,
    frame: Rc<dyn Producer<T>>,
}

enum State<T: 'static> {
    Host(Host<T>),
    Installed(Installed<T>),
}

pub struct Task<T: 'static> {
    state: Option<State<T>>,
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
    Ok(Task { state: Some(State::Host(Host { turns: Rc::downgrade(&turns), id, frame })) })
}

impl<T> Task<T> {
    pub async fn wait(mut self) -> Delivery<T> {
        poll_fn(|cx| {
            if closing(cx) { return Poll::Ready(Closed(self.finish())); }
            let result = match self.state.as_mut().expect("one task owner") {
                State::Installed(active) => active.poll(cx),
                State::Host(host) => {
                    if let Some(result) = host.frame.take() {
                        Poll::Ready(result)
                    } else {
                        let turns = host.turns.upgrade().expect("task wait requires its owning loop");
                        host.frame.listen(turns.waiter(cx));
                        Poll::Pending
                    }
                }
            };
            if result.is_ready() { self.state.take(); }
            result
        }).await
    }

    pub fn background(mut self, place: &'static str) -> Result<(), Failure> {
        let turns = Loop::current(place)?;
        let Some(State::Host(host)) = self.state.as_ref() else { panic!("expected a host task"); };
        if !host.turns.ptr_eq(&Rc::downgrade(&turns)) {
            return Err(Failure::new(crate::Text::literal("Task belongs to another loop"), place));
        }
        turns.detach(host.id, host.frame.clone());
        self.state.take();
        Ok(())
    }

    pub fn retain(
        mut self, independent: bool, admit: impl FnOnce(PollRoot, EndRoot, bool) -> Result<Rights, Failure>,
    ) -> Result<Self, Failure> {
        let Some(State::Installed(task)) = &mut self.state else { panic!("expected an installed task"); };
        if let Err(reason) = task.admit(independent, admit) {
            return Err(self.finish().err().unwrap_or(reason));
        }
        Ok(self)
    }

    // A handoff replaces any retained root. Its old wake may still be queued.
    // Return the package stop action itself, with no second registration or wrapper.
    pub fn detach<S>(
        mut self, admit: impl FnOnce(PollRoot, EndRoot, bool) -> Result<Rights<S>, Failure>,
    ) -> Result<S, Failure> {
        let Some(State::Installed(task)) = &mut self.state else { panic!("expected an installed task"); };
        let handoff = task.transfer().and_then(|()| {
            task.slot.detached.set(true);
            task.register(false, admit)
        });
        match handoff {
            Ok(stop) => {
                self.state.take();
                Ok(stop)
            }
            Err(reason) => {
                task.slot.detached.set(false);
                Err(self.finish().err().unwrap_or(reason))
            }
        }
    }

    fn finish(&mut self) -> Result<(), Failure> {
        match self.state.take() {
            None => Ok(()),
            Some(State::Host(host)) => {
                if let Some(turns) = host.turns.upgrade() { turns.forget(host.id); }
                host.frame.close()
            }
            Some(State::Installed(mut task)) => task.finish(),
        }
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

// An installed application gives its checked driver these two owner-local
// callbacks. Only a clone of the notification waker leaves the owner.
trait Root {
    fn resume(&self) -> Result<Option<bool>, Failure>;
    fn end(&self) -> Result<(), Failure>;
}

pub struct PollRoot(Rc<dyn Root>);
pub struct EndRoot(Rc<dyn Root>);
pub struct Deliver(Rc<Subscription>);
pub type Stop = Box<dyn FnOnce(bool) -> Result<(), Failure>>;

impl PollRoot {
    pub fn call(&self) -> Result<Option<bool>, Failure> { self.0.resume() }
}
impl EndRoot {
    pub fn call(&self) -> Result<(), Failure> { self.0.end() }
}
impl Deliver {
    pub fn call(&self, error: Option<Failure>) -> Result<(), Failure> { self.0.deliver(error) }
}

// Dropping an action releases its Rc. The frame or subscription owns cancellation.
macro_rules! driver_end {
    ($callback:ty) => {
        impl crate::TryRelease for $callback {
            fn try_release(self) -> Result<(), Failure> { Ok(()) }
        }
        impl<E> crate::TryReleaseWith<E> for $callback {
            fn try_release_with(self, _: &E) -> Result<(), Failure> { Ok(()) }
        }
    };
}
driver_end!(PollRoot);
driver_end!(EndRoot);
driver_end!(Deliver);

pub struct Rights<S = Stop> {
    stop: S,
    waker: Waker,
    revoke: Box<dyn FnOnce() -> Result<(), Failure>>,
}

impl<S> Rights<S> {
    pub fn map_stop(self, convert: impl FnOnce(S) -> Stop) -> Rights {
        Rights { stop: convert(self.stop), waker: self.waker, revoke: self.revoke }
    }

    pub fn new<A: Send + 'static>(
        stop: S, action: A, post: fn(&A), end: fn(A) -> Result<(), Failure>,
    ) -> Self {
        let token = WakeRight::new(action, post);
        Self { stop, waker: token.waker(), revoke: Box::new(move || end(token.revoke())) }
    }
}

type Pending<T> = Pin<Box<dyn Future<Output = Delivery<T>>>>;
type Revoke = Box<dyn FnOnce() -> Result<(), Failure>>;

struct Slot<T> {
    pending: RefCell<Option<Pending<T>>>,
    outcome: RefCell<Option<Delivery<T>>>,
    notify: RefCell<Option<(Waker, Revoke)>>,
    release: fn(T) -> Result<(), Failure>,
    detached: std::cell::Cell<bool>,
    transferring: std::cell::Cell<bool>,
    live: std::cell::Cell<bool>,
}

impl<T> Slot<T> {
    fn new(release: fn(T) -> Result<(), Failure>) -> Self {
        Self {
            pending: RefCell::new(None),
            outcome: RefCell::new(None),
            notify: RefCell::new(None),
            release,
            detached: std::cell::Cell::new(false),
            transferring: std::cell::Cell::new(false),
            live: std::cell::Cell::new(true),
        }
    }

    fn publish(&self, result: Delivery<T>) -> Result<(), Failure> {
        if !self.live.replace(false) {
            return result.discard(self.release);
        }
        if self.detached.get() {
            return result.end(self.release);
        }
        self.outcome.replace(Some(result));
        Ok(())
    }

    fn revoke(&self) -> Result<(), Failure> {
        match self.notify.take() {
            Some((_, revoke)) => revoke(),
            None => Ok(()),
        }
    }

    fn step(&self, cx: &mut Context<'_>) -> Result<bool, Failure> {
        let Some(mut future) = self.pending.take() else { return Ok(!self.live.get()); };
        match future.as_mut().poll(cx) {
            Poll::Ready(answer) => {
                drop(future);
                self.publish(answer)?;
                Ok(true)
            }
            Poll::Pending => {
                self.pending.replace(Some(future));
                Ok(false)
            }
        }
    }

}

impl<T> Root for Slot<T> {
    fn resume(&self) -> Result<Option<bool>, Failure> {
        if let Some(ready) = self.outcome.take() {
            debug_assert!(self.detached.get());
            ready.end(self.release)?;
            return Ok(Some(true));
        }
        let waker = self.notify.borrow().as_ref().expect("admitted frame").0.clone();
        self.step(&mut Context::from_waker(&waker)).map(Some)
    }

    fn end(&self) -> Result<(), Failure> {
        let retired = self.revoke();
        if !self.transferring.get() {
            if let Some(mut pending) = self.pending.take() {
                self.live.set(false);
                close_frame(pending.as_mut(), self.release)?;
            }
            if self.detached.get() {
                if let Some(ready) = self.outcome.take() {
                    ready.end(self.release)?;
                }
            }
        }
        retired
    }
}

struct Installed<T> {
    slot: Rc<Slot<T>>,
    // Stop the registration before transferring the pin to an awaiting parent.
    frame: Option<Stop>,
}

impl<T: 'static> Installed<T> {
    fn new(slot: Rc<Slot<T>>) -> Self {
        Self { slot, frame: None }
    }

    fn admit(
        &mut self,
        independent: bool,
        admit: impl FnOnce(PollRoot, EndRoot, bool) -> Result<Rights, Failure>,
    ) -> Result<(), Failure> {
        if self.frame.is_none() && self.slot.live.get() {
            self.frame = Some(self.register(independent, admit)?);
        }
        Ok(())
    }

    fn register<S>(
        &self,
        independent: bool,
        admit: impl FnOnce(PollRoot, EndRoot, bool) -> Result<Rights<S>, Failure>,
    ) -> Result<S, Failure> {
        let rights = admit(PollRoot(self.slot.clone()), EndRoot(self.slot.clone()), independent)?;
        self.slot.notify.replace(Some((rights.waker, rights.revoke)));
        Ok(rights.stop)
    }

    fn transfer(&mut self) -> Result<(), Failure> {
        if let Some(stop) = self.frame.take() {
            self.slot.transferring.set(true);
            let revoked = self.slot.revoke();
            let retired = stop(self.slot.live.get());
            self.slot.transferring.set(false);
            retired?;
            revoked?;
        }
        Ok(())
    }

    fn poll(&mut self, cx: &mut Context<'_>) -> Poll<Delivery<T>> {
        if let Err(reason) = self.transfer() {
            return Poll::Ready(Failed(self.finish().err().unwrap_or(reason)));
        }
        if self.slot.live.get() {
            if let Err(reason) = self.slot.step(cx) { return Poll::Ready(Failed(reason)); }
        }
        match self.slot.outcome.take() {
            Some(answer) => Poll::Ready(answer),
            None => Poll::Pending,
        }
    }

    fn finish(&mut self) -> Result<(), Failure> {
        let retired = self.transfer();
        self.slot.end()?;
        if let Some(value) = self.slot.outcome.take() { value.discard(self.slot.release)?; }
        retired
    }
}

pub fn started<T: 'static>(
    future: impl Future<Output = Delivery<T>> + 'static,
    release: fn(T) -> Result<(), Failure>,
) -> Result<Task<T>, Failure> {
    let slot = Rc::new(Slot::new(release));
    slot.pending.replace(Some(Box::pin(future)));
    slot.step(&mut Context::from_waker(Waker::noop()))?;
    Ok(Task { state: Some(State::Installed(Installed::new(slot))) })
}

pub fn started_with<T: 'static, U: 'static>(
    future: impl Future<Output = Delivery<U>> + 'static,
    convert: impl FnOnce(U) -> Delivery<T> + 'static,
    release: fn(T) -> Result<(), Failure>,
) -> Result<Task<T>, Failure> {
    started(async move {
        match future.await {
            Delivered(value) => convert(value),
            Failed(error) => Failed(error),
            Closed(result) => Closed(result),
        }
    }, release)
}

struct Subscription {
    live: std::cell::Cell<bool>,
    result: RefCell<Option<Delivery<()>>>,
    waiter: RefCell<Option<Waker>>,
}

impl Subscription {
    fn deliver(&self, error: Option<Failure>) -> Result<(), Failure> {
        if self.live.replace(false) {
            self.result.replace(Some(match error { Some(e) => Failed(e), None => Delivered(()) }));
            if let Some(waiter) = self.waiter.take() { waiter.wake(); }
        }
        Ok(())
    }
}

pub fn subscription(
    install: impl FnOnce(Deliver) -> Result<Stop, Failure>,
) -> Result<Task<()>, Failure> {
    let slot = Rc::new(Subscription {
        live: std::cell::Cell::new(true),
        result: RefCell::new(None),
        waiter: RefCell::new(None),
    });
    let mut ticket = Some(install(Deliver(slot.clone()))?);
    let waiting = poll_fn(move |cx| {
        if closing(cx) {
            slot.waiter.take();
            let live = slot.live.replace(false);
            return Poll::Ready(Closed(ticket.take().unwrap()(live)));
        }
        if let Some(value) = slot.result.take() {
            return Poll::Ready(match ticket.take().unwrap()(false) {
                Ok(()) => value,
                Err(error) => Failed(error),
            });
        }
        slot.waiter.replace(Some(cx.waker().clone()));
        Poll::Pending
    });
    started(waiting, |_| Ok(()))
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
#[cfg(test)]
mod installed {
    use super::*;
    use std::cell::Cell;
    use std::sync::{Arc, atomic::{AtomicUsize, Ordering::SeqCst}};

    #[derive(Clone, Default)]
    struct Queue {
        frame: Rc<RefCell<Option<(PollRoot, EndRoot)>>>,
        posts: Arc<AtomicUsize>,
        ends: Arc<AtomicUsize>,
        stops: Rc<Cell<usize>>,
    }

    impl Queue {
        fn admit(&self, poll: PollRoot, end: EndRoot, independent: bool) -> Result<Rights, Failure> {
            assert!(!independent);
            assert!(self.frame.replace(Some((poll, end))).is_none());
            let owner = self.clone();
            let stop: Stop = Box::new(move |cancel| {
                if cancel {
                    owner.stops.set(owner.stops.get() + 1);
                    owner.finish()?;
                }
                Ok(())
            });
            Ok(Rights::new(stop, (self.posts.clone(), self.ends.clone()),
                |pair| { pair.0.fetch_add(1, SeqCst); },
                |pair| { pair.1.fetch_add(1, SeqCst); Ok(()) }))
        }

        fn turn(&self) -> Result<bool, Failure> {
            let (poll, end) = self.frame.take().expect("scheduled turn");
            match poll.call() {
                Ok(Some(true)) => { end.call()?; Ok(true) }
                Ok(_) => { self.frame.replace(Some((poll, end))); Ok(false) }
                Err(error) => { end.call()?; Err(error) }
            }
        }

        fn finish(&self) -> Result<(), Failure> {
            if let Some((_, end)) = self.frame.take() { end.call()?; }
            Ok(())
        }
    }

    fn release(counter: Rc<Cell<usize>>) -> Result<(), Failure> {
        counter.set(counter.get() + 1);
        Ok(())
    }

    #[test]
    fn ready_has_no_ticket_until_detached_and_ends_on_the_queued_turn() {
        let count = Rc::new(Cell::new(0));
        let queue = Queue::default();
        let value = count.clone();
        let task = started(async move { Delivered(value) }, release).unwrap();
        let task = task.retain(false, |_, _, _| panic!("ready")).unwrap();
        task.detach(|p, e, i| queue.admit(p, e, i)).unwrap()(false).unwrap();
        assert_eq!(count.get(), 0);
        assert!(queue.turn().unwrap());
        assert_eq!(count.get(), 1);
        assert_eq!(queue.ends.load(SeqCst), 1);
    }

    #[test]
    fn pending_pin_moves_to_the_parent_after_the_old_wake_is_revoked() {
        let queue = Queue::default();
        let stale = Rc::new(RefCell::new(None));
        let record = stale.clone();
        let mut step = 0;
        let future = poll_fn(move |cx| {
            step += 1;
            match step {
                1 => Poll::Pending,
                2 => {
                    record.replace(Some(cx.waker().clone()));
                    cx.waker().wake_by_ref();
                    Poll::Pending
                }
                3 => Poll::Ready(Delivered(41)),
                _ => panic!("polled after completion"),
            }
        });
        let task = started(future, |_| Ok(())).unwrap();
        let task = task.retain(false, |p, e, i| queue.admit(p, e, i)).unwrap();
        let task = task.retain(false, |_, _, _| panic!("duplicate admission")).unwrap();
        assert!(!queue.turn().unwrap());
        let mut waiting = std::pin::pin!(task.wait());
        assert!(matches!(waiting.as_mut().poll(&mut Context::from_waker(Waker::noop())), Poll::Ready(Delivered(41))));
        stale.take().unwrap().wake();
        assert_eq!(queue.posts.load(SeqCst), 1);
        assert_eq!(queue.stops.get(), 1);
        assert_eq!(queue.ends.load(SeqCst), 1);
    }

    #[test]
    fn closing_a_retained_root_invalidates_delivery_before_cancel_and_preserves_failure() {
        let queue = Queue::default();
        let task = subscription(|deliver| Ok(Box::new(move |cancel| {
            assert!(cancel);
            deliver.call(None)?;
            Err(Failure::new(crate::Text::literal("cancel"), "test"))
        }))).unwrap();
        let task = task.retain(false, |p, e, i| queue.admit(p, e, i)).unwrap();
        assert!(!queue.turn().unwrap());
        assert!(task.close().is_err());
        assert_eq!(queue.stops.get(), 1);
        assert_eq!(queue.ends.load(SeqCst), 1);
        assert_eq!(queue.posts.load(SeqCst), 0);
    }

    #[test]
    fn detached_subscription_retires_its_old_root_and_offers_failure_once() {
        let queue = Queue::default();
        let notification = Rc::new(RefCell::new(None));
        let count = Rc::new(Cell::new(0));
        let ended = count.clone();
        let task = subscription(|deliver| {
            notification.replace(Some(deliver));
            Ok(Box::new(move |cancel| {
                assert!(!cancel);
                ended.set(ended.get() + 1);
                Ok(())
            }))
        }).unwrap();
        let task = task.retain(false, |p, e, i| queue.admit(p, e, i)).unwrap();
        assert!(!queue.turn().unwrap());
        let stop = task.detach(|p, e, i| queue.admit(p, e, i)).unwrap();
        assert_eq!(queue.stops.get(), 1);
        assert_eq!(queue.ends.load(SeqCst), 1);
        stop(false).unwrap();
        assert!(!queue.turn().unwrap());
        let complete = notification.take().unwrap();
        complete.call(Some(Failure::new(crate::Text::literal("failed"), "test"))).unwrap();
        complete.call(None).unwrap();
        assert_eq!(queue.posts.load(SeqCst), 1);
        assert!(queue.turn().is_err());
        assert_eq!(queue.ends.load(SeqCst), 2);
        assert_eq!(count.get(), 1);
        assert!(queue.frame.borrow().is_none());
    }

    #[test]
    fn stopping_a_background_wait_consumes_the_subscription_once() {
        let queue = Queue::default();
        let count = Rc::new(Cell::new(0));
        let ended = count.clone();
        let task = subscription(|_| Ok(Box::new(move |cancel| {
            assert!(cancel);
            ended.set(ended.get() + 1);
            Ok(())
        }))).unwrap();
        let stop = task.detach(|p, e, i| queue.admit(p, e, i)).unwrap();
        stop(true).unwrap();
        assert_eq!(count.get(), 1);
        assert_eq!(queue.stops.get(), 1);
        assert!(queue.frame.borrow().is_none());
    }

    #[test]
    fn failed_admission_closes_the_child_and_reports_its_cleanup_failure() {
        let task = subscription(|_| Ok(Box::new(|cancel| {
            assert!(cancel);
            Err(Failure::new(crate::Text::literal("close"), "end"))
        }))).unwrap();
        let failure = task.detach::<()>(|_, _, _| {
            Err(Failure::new(crate::Text::literal("admit"), "frame"))
        }).unwrap_err();
        assert!(failure.to_string().contains("close"));
    }

    #[test]
    fn native_conversion_runs_only_for_a_value() {
        let task = started_with(async { Delivered(4) }, |n| Delivered(n + 1), |_| Ok(())).unwrap();
        let mut wait = std::pin::pin!(task.wait());
        let mut cx = Context::from_waker(Waker::noop());
        assert!(matches!(wait.as_mut().poll(&mut cx), Poll::Ready(Delivered(5))));
        let task = started_with(async { Closed(Ok(())) }, |_: ()| -> Delivery<()> {
            panic!("converted close")
        }, |_| Ok(())).unwrap();
        let mut wait = std::pin::pin!(task.wait());
        assert!(matches!(wait.as_mut().poll(&mut cx), Poll::Ready(Closed(Ok(())))));
    }
}
