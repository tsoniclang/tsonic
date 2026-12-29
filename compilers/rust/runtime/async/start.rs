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
    // The loop adapters move their argument. Keep the root frame here,
    // including in debug builds where each move needs its own stack slot.
    let entry = pin!(entry);
    plain(|| crate::events::program(checked(move || entry, "main")))
}

pub fn enter<T>(entry: impl FnOnce() -> Result<T, Failure>) -> Result<T, Failure> {
    crate::turns::drive(async move { entry() })
}

pub fn run(entry: impl FnOnce() -> Result<(), Failure>) -> ExitCode {
    plain(|| crate::events::program(async move { entry() }))
}

use crate::turns::{Loop, Owner};
use std::{future::poll_fn, pin::{Pin, pin}, rc::Rc};

/// Drive a handwritten asynchronous entry on a fresh loop.
pub use crate::turns::drive as finish;

pub fn require(place: &'static str) -> Result<(), Failure> {
    Loop::current(place).map(drop)
}

// The frame is pinned on the caller's stack. Only a frame which was
// actually polled and suspended needs a final poll on cancellation.
struct Pending<'a, T, F: Future<Output = Delivery<T>>> {
    frame: Pin<&'a mut F>,
    turns: Rc<Loop>,
    owner: Option<Rc<Owner>>,
    release: fn(T) -> Result<(), Failure>,
    active: bool,
}

impl<T, F: Future<Output = Delivery<T>>> Drop for Pending<'_, T, F> {
    fn drop(&mut self) {
        if !self.active { return; }
        let end = self.turns.within(self.owner.clone(), || {
            crate::task::close_frame(self.frame.as_mut(), self.release)
        });
        if let Err(error) = end { self.turns.unhandled(error); }
    }
}

pub(crate) async fn checked<F: Future<Output = Delivery<()>>>(
    make: impl FnOnce() -> F, place: &'static str,
) -> Result<(), Failure> {
    entry(make, |_| Ok(()), place, None).await
}

/// A host entry whose input lifetime reaches a suspension. A notification
/// can wake the client but cannot run any code that uses its loans.
pub async fn borrowed<T, F: Future<Output = Delivery<T>>>(
    make: impl FnOnce() -> F, release: fn(T) -> Result<(), Failure>, place: &'static str,
) -> Result<T, Failure> {
    entry(make, release, place, Some(Owner::client())).await
}

async fn entry<T, F: Future<Output = Delivery<T>>>(
    make: impl FnOnce() -> F, release: fn(T) -> Result<(), Failure>,
    place: &'static str, owner: Option<Rc<Owner>>,
) -> Result<T, Failure> {
    let turns = Loop::current(place)?;
    let frame = pin!(turns.within(owner.clone(), make));
    let mut pending = Pending { frame, turns, owner, release, active: false };
    poll_fn(|cx| {
        let result = if let Some(owner) = &pending.owner {
            let waker = cx.waker().clone();
            pending.turns.client(owner, &waker, || pending.frame.as_mut().poll(cx))
        } else {
            pending.frame.as_mut().poll(cx)
        };
        pending.active = result.is_pending();
        result.map(|answer| match answer {
            Delivery::Delivered(value) => Ok(value),
            Delivery::Failed(e) => Err(e),
            Delivery::Closed(_) => unreachable!("entry closed on normal poll"),
        })
    }).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{cell::Cell, task::{Context, Poll, Waker}};

    #[test]
    fn large_root_frame_stays_in_the_entry_thread() {
        std::thread::Builder::new().stack_size(2 * 1024 * 1024).spawn(|| {
            let bytes = [42u8; 96 * 1024];
            let mut first = true;
            let entry = poll_fn(move |cx| {
                if std::mem::take(&mut first) {
                    cx.waker().wake_by_ref();
                    return Poll::Pending;
                }
                assert_eq!(std::hint::black_box(&bytes)[0], 42);
                Poll::Ready(Delivery::Delivered(()))
            });
            assert!(std::mem::size_of_val(&entry) >= bytes.len());
            assert_eq!(run_task(entry), ExitCode::SUCCESS);
        }).unwrap().join().unwrap();
    }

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
    async fn turn() {
        let mut first = true;
        poll_fn(|cx| {
            if std::mem::take(&mut first) {
                cx.waker().wake_by_ref();
                Poll::Pending
            } else { Poll::Ready(()) }
        }).await;
    }

    // Like a compiled child, keep a pointer whose lifetime belongs to the
    // public future. This pointer may be read only during that future's poll.
    fn reader(value: *const u32, count: Rc<Cell<u32>>) -> impl Future<Output = Delivery<u32>> {
        poll_fn(move |cx| {
            count.set(count.get() + 1);
            if crate::task::closing(cx) { return Poll::Ready(Delivery::Closed(Ok(()))); }
            if count.get() == 1 {
                cx.waker().wake_by_ref();
                Poll::Pending
            } else {
                // The host poll guarantees the grant is still live here.
                Poll::Ready(Delivery::Delivered(unsafe { *value }))
            }
        })
    }

    async fn read(value: &u32, calls: Rc<Cell<u32>>, child: bool) -> Delivery<u32> {
        let work = reader(value, calls);
        if child {
            crate::task::begin(work, |_| Ok(()), "child").unwrap().wait().await
        } else { work.await }
    }

    #[test]
    fn forgotten_future_cannot_resume_a_read_or_its_child() {
        for child in [false, true] {
            finish(async {
                let calls = Rc::new(Cell::new(0));
                let backing = Box::new(42);
                let mut host = Box::pin(borrowed(|| read(&backing, calls.clone(), child), |_| Ok(()), "host"));
                poll_fn(|cx| Poll::Ready(assert!(host.as_mut().poll(cx).is_pending()))).await;
                std::mem::forget(host);
                drop(backing);
                turn().await;
                assert_eq!(calls.get(), 1);
                Ok(())
            }).unwrap();
        }
    }

    #[test]
    fn client_controls_resumption_and_drop_also_closes_children() {
        for child in [false, true] {
            for close in [false, true] {
                finish(async {
                    let calls = Rc::new(Cell::new(0));
                    let backing = Box::new(42);
                    let mut host = Box::pin(borrowed(|| read(&backing, calls.clone(), child), |_| Ok(()), "host"));
                    poll_fn(|cx| Poll::Ready(assert!(host.as_mut().poll(cx).is_pending()))).await;
                    turn().await;
                    assert_eq!(calls.get(), 1);
                    if close { drop(host); }
                    else { assert_eq!(host.await?, 42); }
                    drop(backing);
                    turn().await;
                    assert_eq!(calls.get(), 2);
                    Ok(())
                }).unwrap();
            }
        }
    }

    #[test]
    fn background_keeps_its_already_started_children_when_client_drops() {
        use crate::task::{begin, Delivery::*};
        let ran = Rc::new(Cell::new(false));
        let seen = ran.clone();
        finish(async {
            let mut host = Box::pin(borrowed(|| async move {
                begin(async move {
                    let nested = begin(async move {
                        turn().await;
                        seen.set(true);
                        Delivered(())
                    }, |_| Ok(()), "nested").unwrap();
                    nested.wait().await
                }, |_| Ok(()), "background").unwrap().background("detach").unwrap();
                poll_fn(|cx| {
                    if crate::task::closing(cx) { Poll::Ready(Closed(Ok(()))) }
                    else { Poll::Pending }
                }).await
            }, |_: ()| Ok(()), "host"));
            poll_fn(|cx| Poll::Ready(assert!(host.as_mut().poll(cx).is_pending()))).await;
            drop(host);
            Ok(())
        }).unwrap();
        assert!(ran.get());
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
