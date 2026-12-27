use crate::{Failure, task::Delivery};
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

pub fn run_task(entry: impl Future<Output = Delivery<()>>) -> ExitCode {
    plain(|| crate::events::program(checked(move || entry, "main")))
}

pub fn enter<T>(entry: impl FnOnce() -> Result<T, Failure>) -> Result<T, Failure> {
    crate::turns::drive(async move { entry() })
}

pub fn run(entry: impl FnOnce() -> Result<(), Failure>) -> ExitCode {
    plain(|| crate::events::program(async move { entry() }))
}

use crate::turns::Loop;
use std::{future::poll_fn, pin::{Pin, pin}, rc::Rc, task::Poll};

/// Drive a handwritten asynchronous entry on a fresh loop.
pub use crate::turns::drive as finish;

pub fn require(place: &'static str) -> Result<(), Failure> {
    Loop::current(place).map(drop)
}

// The frame is pinned on the caller's stack. Only a frame which was
// actually polled and suspended needs a final poll on cancellation.
struct Pending<'a, F: Future<Output = Delivery<()>>> {
    frame: Pin<&'a mut F>,
    turns: Rc<Loop>,
    active: bool,
}

impl<F: Future<Output = Delivery<()>>> Drop for Pending<'_, F> {
    fn drop(&mut self) {
        if !self.active { return; }
        if let Err(error) = crate::task::close_frame(self.frame.as_mut(), |_| Ok(())) {
            self.turns.unhandled(error);
        }
    }
}

pub(crate) async fn checked<F: Future<Output = Delivery<()>>>(
    make: impl FnOnce() -> F, place: &'static str,
) -> Result<(), Failure> {
    let turns = Loop::current(place)?;
    let mut pending = Pending { frame: pin!(make()), turns, active: false };
    poll_fn(|cx| {
        let result = pending.frame.as_mut().poll(cx);
        pending.active = result.is_pending();
        result.map(|answer| match answer {
            Delivery::Delivered(()) => Ok(()),
            Delivery::Failed(e) => Err(e),
            Delivery::Closed(_) => unreachable!("entry closed on normal poll"),
        })
    }).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{cell::Cell, task::{Context, Waker}};

    #[test]
    fn only_an_admitted_entry_constructs_the_child() {
        let made = Cell::new(false);
        let make = || {
            assert!(!made.replace(true));
            async { Delivery::Delivered(()) }
        };
        drop(checked(make, "unpolled"));
        assert!(!made.get());
        let mut cx = Context::from_waker(Waker::noop());
        let mut missing = pin!(checked(make, "entry"));
        let Poll::Ready(Err(error)) = missing.as_mut().poll(&mut cx) else { panic!() };
        assert_eq!(error.place(), "entry");
        assert!(!made.get());
        enter(|| {
            let mut ready = pin!(checked(make, "ready"));
            assert!(matches!(ready.as_mut().poll(&mut cx), Poll::Ready(Ok(()))));
            Ok(())
        }).unwrap();
        assert!(made.get());
    }

    #[test]
    fn dropped_export_reports_cleanup_failure() {
        let polls = Cell::new(0);
        let result = enter(|| {
            let mut future = pin!(checked(|| poll_fn(|cx| {
                polls.set(polls.get() + 1);
                if crate::task::closing(cx) {
                    Poll::Ready(Delivery::Closed(Err(Failure::new(crate::Text::literal("cleanup"), "here"))))
                } else { Poll::Pending }
            }), "entry"));
            assert!(future.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending());
            Ok(())
        });
        assert_eq!(result.unwrap_err().place(), "here");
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
