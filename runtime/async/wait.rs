#![forbid(unsafe_code)]

use crate::{Failure, times::Schedule, turns::Loop};
use std::cell::{Cell, RefCell};
use std::future::Future;
use std::pin::Pin;
use std::rc::Rc;
use std::task::{Context, Poll, Waker};
use std::time::Duration;

pub use crate::poller::{Watch, watch, interrupt};
pub use crate::pool::{answer, work, Sender, submit};
pub use crate::times::Timer;
pub use crate::turns::drive as finish;
/// Blocking waits since the current loop started. Zero outside a loop.
/// Read twice and subtract for the idle part of a sampling interval.
pub use crate::turns::idle_time;

pub fn timer(
    delay: Duration,
    handler: impl FnMut() -> Result<Option<Duration>, Failure> + 'static,
) -> Result<Timer, Failure> {
    let turns = Loop::current("timer")?;
    Ok(turns.times.add(Schedule::After(delay), Box::new(handler)))
}

// Generated entries establish this precondition before entering a link
// which can retain a callback. A handwritten host uses timer instead.
pub fn program_timer(
    delay: Duration,
    handler: impl FnMut() -> Result<Option<Duration>, Failure> + 'static,
) -> Timer {
    timer(delay, handler).expect("generated timer registration requires an active loop")
}

/// Run once on the next timer turn. Keep successful captures until cancellation
/// or loop shutdown. Refresh has no effect on this one-shot registration.
pub fn program_activity(mut handler: impl FnMut() -> Result<(), Failure> + 'static) -> Timer {
    let turns = Loop::current("activity").expect("generated activity requires an active loop");
    turns.times.add(Schedule::Activity, Box::new(move || handler().map(|()| None)))
}

/// Register without a deadline. The first refresh arms a single callback.
pub fn program_turn(mut handler: impl FnMut() -> Result<(), Failure> + 'static) -> Timer {
    let turns = Loop::current("turn").expect("generated turn requires an active loop");
    turns.times.add(Schedule::Turn, Box::new(move || handler().map(|()| None)))
}

pub fn at_end(action: impl FnOnce() -> Result<(), Failure> + 'static) -> Result<(), Failure> {
    Loop::current("at_end")?.times.at_end(Box::new(action));
    Ok(())
}

#[derive(Default)]
struct Alarm {
    ready: Cell<bool>,
    waker: RefCell<Option<Waker>>,
}

impl Alarm {
    fn wake(&self) {
        self.ready.set(true);
        if let Some(waker) = self.waker.take() { waker.wake(); }
    }

    fn poll(&self, cx: &mut Context<'_>) -> Poll<Result<(), Failure>> {
        if self.ready.get() { return Poll::Ready(Ok(())); }
        self.waker.replace(Some(cx.waker().clone()));
        Poll::Pending
    }
}

pub struct Readiness {
    alarm: Rc<Alarm>,
    watch: Watch,
}

impl Future for Readiness {
    type Output = Result<(), Failure>;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        self.alarm.poll(cx)
    }
}

impl Drop for Readiness {
    fn drop(&mut self) { self.watch.cancel(); }
}

fn readiness(fd: std::os::fd::RawFd, write: bool) -> Result<Readiness, Failure> {
    let alarm = Rc::new(Alarm::default());
    let signal = alarm.clone();
    let watch = watch(fd, write, move || { signal.wake(); Ok(false) })?;
    Ok(Readiness { alarm, watch })
}

pub fn readable(fd: std::os::fd::RawFd) -> Result<Readiness, Failure> { readiness(fd, false) }
pub fn writable(fd: std::os::fd::RawFd) -> Result<Readiness, Failure> { readiness(fd, true) }

pub struct Sleep {
    alarm: Rc<Alarm>,
    timer: Timer,
}

pub fn sleep(delay: Duration) -> Result<Sleep, Failure> {
    let alarm = Rc::new(Alarm::default());
    let signal = alarm.clone();
    let timer = timer(delay, move || {
        signal.wake();
        Ok(None)
    })?;
    Ok(Sleep { alarm, timer })
}

impl Future for Sleep {
    type Output = Result<(), Failure>;

    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        self.alarm.poll(cx)
    }
}

impl Drop for Sleep {
    fn drop(&mut self) {
        self.timer.cancel();
        self.alarm.waker.take();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Text, task};
    const NOW: Duration = Duration::ZERO;

    #[test]
    fn outside_loop() {
        assert!(sleep(NOW).is_err());
        assert!(timer(NOW, || Ok(None)).is_err());
        assert!(at_end(|| Ok(())).is_err());
    }

    #[test]
    fn timer_without_a_background_task_does_not_extend_main() {
        finish(async {
            program_timer(NOW, || panic!("after main"));
            Ok(())
        }).unwrap();
    }

    #[test]
    fn a_background_task_can_wait_after_main() {
        let called = Rc::new(Cell::new(false));
        let flag = called.clone();
        finish(async {
            drop(timer(NOW, move || { flag.set(true); Ok(None) })?);
            task::begin(async { sleep(NOW).unwrap().await.into() }, |_| Ok(()), "delay")?.background("run")
        }).unwrap();
        assert!(called.get());
    }

    #[test]
    fn refresh_and_cancel_inside_a_call() {
        let count = Rc::new(Cell::new(0));
        let calls = count.clone();
        let current = Rc::new(RefCell::new(None::<Timer>));
        let handle = current.clone();
        finish(async {
            current.replace(Some(timer(NOW, move || {
                let timer = handle.borrow();
                let timer = timer.as_ref().unwrap();
                calls.set(calls.get() + 1);
                if calls.get() == 1 {
                    timer.refresh(NOW);
                    return Ok(None);
                }
                timer.cancel();
                Ok(Some(NOW))
            })?));
            sleep(NOW)?.await?;
            sleep(NOW)?.await
        }).unwrap();
        assert_eq!(count.get(), 2);
    }

    #[test]
    fn endings_run_in_reverse_and_last_error_wins() {
        let error = finish(async {
            for place in ["last", "first"] {
                at_end(move || Err(Failure::new(Text::literal("end"), place)))?;
            }
            timer(NOW, || Err(Failure::new(Text::literal("tick"), "timer")))?;
            sleep(NOW)?.await
        }).unwrap_err();
        assert_eq!(error.place(), "last");
    }

    #[test]
    fn work_started_by_endings_runs_before_its_registrations_retire() {
        let log = Rc::new(RefCell::new(Vec::new()));
        let ends = log.clone();
        finish(async {
            at_end(move || {
                ends.borrow_mut().push("end");
                let last = ends.clone();
                at_end(move || { last.borrow_mut().push("last"); Ok(()) })?;
                let done = ends.clone();
                task::begin(async move {
                    let answer = sleep(NOW).unwrap().await;
                    done.borrow_mut().push("timer");
                    answer.into()
                }, |_| Ok(()), "timer")?.background("detach")
            })
        }).unwrap();
        assert_eq!(*log.borrow(), ["end", "timer", "last"]);
    }

    #[test]
    fn failure_closes_work_started_by_an_end_without_running_its_timer() {
        let error = finish(async {
            at_end(|| {
                task::begin(crate::native_future(sleep(NOW)?, |_| Err(crate::fault::bounds("end"))),
                    |_| panic!("delivered after failure"), "end")?.background("end")
            })?;
            Err::<(), _>(Failure::new(Text::literal("entry"), "entry"))
        }).unwrap_err();
        assert_eq!(error.place(), "end");
    }

}

// Local waits hold a task number, never an external wake token.
#[derive(Clone)]
pub struct Signal(Rc<SignalState>);

struct SignalState {
    owner: std::rc::Weak<Loop>,
    pending: Cell<bool>,
    listening: Cell<bool>,
    waiter: RefCell<Option<crate::turns::Waiter>>,
}

struct Listening<'a>(&'a SignalState);

impl Drop for Listening<'_> {
    fn drop(&mut self) { self.0.listening.set(false); self.0.waiter.take(); }
}

impl Signal {
    pub fn new() -> Result<Self, Failure> {
        let owner = Rc::downgrade(&Loop::current("signal")?);
        Ok(Self(Rc::new(SignalState {
            owner, listening: Cell::new(false), pending: Cell::new(false), waiter: RefCell::new(None),
        })))
    }

    pub fn wake(&self) {
        self.0.pending.set(true);
        let waiter = self.0.waiter.take();
        if let Some(waiter) = waiter { waiter.wake(); }
    }

    pub async fn wait(&self) -> Result<(), Failure> {
        let turns = Loop::current("signal")?;
        if !self.0.owner.ptr_eq(&Rc::downgrade(&turns)) {
            return Err(Failure::new(crate::Text::literal("Signal belongs to another loop"), "signal"));
        }
        if self.0.listening.replace(true) {
            return Err(Failure::new(crate::Text::literal("Signal already has a waiter"), "signal"));
        }
        let _listener = Listening(&self.0);
        std::future::poll_fn(|cx| {
            if self.0.pending.replace(false) { return Poll::Ready(Ok(())); }
            self.0.waiter.replace(Some(turns.waiter(cx)));
            Poll::Pending
        }).await
    }
}

#[cfg(test)]
mod signal_tests {
    use super::*;

    #[test]
    #[cfg_attr(miri, ignore = "virtual time can reach the deadline without blocking")]
    fn idle_time_belongs_to_the_installed_loop() {
        assert_eq!(idle_time(), Duration::ZERO);
        finish(async {
            assert_eq!(idle_time(), Duration::ZERO);
            sleep(Duration::from_millis(10))?.await?;
            assert!(idle_time() > Duration::ZERO);
            Ok(())
        }).unwrap();
        assert_eq!(idle_time(), Duration::ZERO);
    }

    #[test]
    fn a_pending_local_wait_reports_no_error() {
        assert!(Signal::new().is_err());
        finish(async {
            let signal = Signal::new()?;
            let wait = std::pin::pin!(signal.wait());
            assert!(wait.poll(&mut Context::from_waker(Waker::noop())).is_pending());
            Ok(())
        }).unwrap();
    }

    #[test]
    fn local_notifications_coalesce_and_resume() {
        finish(async {
            let signal = Signal::new()?;
            signal.wake();
            signal.wake();
            signal.wait().await?;
            let other = signal.clone();
            timer(Duration::ZERO, move || { other.wake(); Ok(None) })?;
            signal.wait().await
        }).unwrap();
    }

    #[test]
    fn cancellation_releases_the_waiter() {
        finish(async {
            let signal = Signal::new()?;
            let mut first = Box::pin(signal.wait());
            std::future::poll_fn(|cx| {
                assert!(first.as_mut().poll(cx).is_pending());
                Poll::Ready(())
            }).await;
            assert!(signal.wait().await.is_err());
            drop(first);
            signal.wake();
            signal.wait().await
        }).unwrap();
    }
}
