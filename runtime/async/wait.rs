use crate::{Failure, turns::Loop};
use std::cell::{Cell, RefCell};
use std::future::Future;
use std::pin::Pin;
use std::rc::Rc;
use std::task::{Context, Poll, Waker};
use std::time::Duration;

pub use crate::poller::{Watch, watch, interrupt};
pub use crate::pool::{answer, work, Sender};
pub use crate::times::Timer;
pub use crate::turns::drive as finish;

pub fn timer(
    delay: Duration,
    handler: impl FnMut() -> Result<Option<Duration>, Failure> + 'static,
) -> Result<Timer, Failure> {
    let turns = Loop::current("timer")?;
    Ok(turns.times.add(delay, Box::new(handler)))
}

// Generated entries establish this precondition before entering a link
// which can retain a callback. A handwritten host uses timer instead.
pub fn program_timer(
    delay: Duration,
    handler: impl FnMut() -> Result<Option<Duration>, Failure> + 'static,
) -> Timer {
    timer(delay, handler).expect("generated timer registration requires an active loop")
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
        if crate::task::closing() { return Poll::Ready(Err(Failure::close())); }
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
            task::begin(async { sleep(NOW)?.await }, |_| Ok(()), "delay")?.background("run")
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
        assert_eq!(error.place(), Some("last"));
    }

    #[test]
    fn task_detached_during_shutdown_is_closed() {
        let error = finish(async {
            at_end(|| {
                task::begin(async {
                    let _ = sleep(Duration::from_secs(60))?.await;
                    Err(Failure::new(Text::literal("close"), "end"))
                }, |_: ()| Ok(()), "end")?.background("end")
            })
        }).unwrap_err();
        assert_eq!(error.place(), Some("end"));
    }
}
