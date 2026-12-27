use crate::Failure;
use std::io::{self, Write};
use std::process::ExitCode;

pub fn plain(entry: impl FnOnce() -> Result<(), Failure>) -> ExitCode {
    match entry() {
        Ok(()) => ExitCode::from(crate::events::status().unwrap_or(0) as u8),
        Err(failure) => {
            let _ = writeln!(io::stderr().lock(), "{failure}");
            ExitCode::FAILURE
        }
    }
}

pub fn run_task(entry: impl Future<Output = Result<(), Failure>>) -> ExitCode {
    plain(|| crate::events::program(entry))
}

pub fn enter<T>(entry: impl FnOnce() -> Result<T, Failure>) -> Result<T, Failure> {
    crate::turns::drive(async move { entry() })
}

pub fn run(entry: impl FnOnce() -> Result<(), Failure>) -> ExitCode {
    run_task(async move { entry() })
}

use crate::turns::Loop;
use std::{future::poll_fn, pin::{Pin, pin}, rc::Rc, task::{Context, Poll, Waker}};

/// Drive a handwritten asynchronous entry on a fresh loop.
pub use crate::turns::drive as finish;

pub fn require(place: &'static str) -> Result<(), Failure> {
    Loop::current(place).map(drop)
}

// The frame is pinned on the caller's stack. Only a frame which was
// actually polled and suspended needs a final poll on cancellation.
struct Pending<'a, F: Future<Output = Result<T, Failure>>, T> {
    frame: Pin<&'a mut F>,
    turns: Rc<Loop>,
    active: bool,
}

impl<F: Future<Output = Result<T, Failure>>, T> Drop for Pending<'_, F, T> {
    fn drop(&mut self) {
        if !self.active { return; }
        let mut cx = Context::from_waker(Waker::noop());
        match crate::task::close_poll(|| self.frame.as_mut().poll(&mut cx)) {
            Poll::Ready(Err(error)) => {
                if let Err(error) = crate::task::close_result(error) {
                    self.turns.unhandled(error);
                }
            }
            Poll::Pending => std::process::abort(),
            Poll::Ready(Ok(_)) => {}
        }
    }
}

pub async fn checked<T, F: Future<Output = Result<T, Failure>>>(
    make: impl FnOnce() -> F,
    place: &'static str,
) -> Result<T, Failure> {
    let turns = Loop::current(place)?;
    let mut pending = Pending { frame: pin!(async move { make().await }), turns, active: false };
    poll_fn(|cx| {
        let result = pending.frame.as_mut().poll(cx);
        pending.active = result.is_pending();
        result
    }).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn only_an_admitted_entry_constructs_the_child() {
        let made = Cell::new(false);
        let make = || {
            assert!(!made.replace(true));
            async { Ok(7) }
        };
        drop(checked(make, "unpolled"));
        assert!(!made.get());
        let mut cx = Context::from_waker(Waker::noop());
        let mut missing = pin!(checked(make, "entry"));
        let Poll::Ready(Err(error)) = missing.as_mut().poll(&mut cx) else { panic!() };
        assert_eq!(error.place(), Some("entry"));
        assert!(!made.get());
        enter(|| {
            let mut ready = pin!(checked(make, "ready"));
            assert!(matches!(ready.as_mut().poll(&mut cx), Poll::Ready(Ok(7))));
            Ok(())
        }).unwrap();
        assert!(made.get());
    }

    #[test]
    fn dropped_export_reports_cleanup_failure() {
        let polls = Cell::new(0);
        let result = enter(|| {
            let mut future = pin!(checked(|| poll_fn(|_| {
                polls.set(polls.get() + 1);
                if crate::task::closing() {
                    Poll::Ready(Err::<(), _>(Failure::new(crate::Text::literal("cleanup"), "here")))
                } else { Poll::Pending }
            }), "entry"));
            assert!(future.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending());
            Ok(())
        });
        assert_eq!(result.unwrap_err().place(), Some("here"));
        assert_eq!(polls.get(), 2);
    }
}

pub fn unhandled(error: Failure) { report(error, false); }

pub(crate) fn report(error: Failure, task: bool) {
    match Loop::current("release") {
        Ok(turns) => turns.report(error, task),
        Err(_) => {
            let _ = writeln!(io::stderr().lock(), "{error}");
            std::process::abort();
        }
    }
}
