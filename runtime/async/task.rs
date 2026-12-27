use crate::{
    Failure,
    turns::{Loop, Runnable, Waiter},
};
use std::cell::{Cell, RefCell};
use std::future::{Future, poll_fn};
use std::pin::Pin;
use std::rc::{Rc, Weak};
use std::task::{Context, Poll, Waker};

thread_local! {
    static CLOSING: Cell<bool> = const { Cell::new(false) };
}

struct Restore(bool);
impl Drop for Restore {
    fn drop(&mut self) {
        CLOSING.set(self.0);
    }
}

pub fn closing() -> bool {
    CLOSING.get()
}

// Every generated suspension observes the same close signal, including
// direct awaits without a separately allocated task frame.
pub(crate) fn close_poll<T>(poll: impl FnOnce() -> T) -> T {
    let _restore = Restore(CLOSING.replace(true));
    poll()
}

pub(crate) fn close_result(mut error: Failure) -> Result<(), Failure> {
    if error.closing && error.place().is_none() { return Ok(()); }
    // A cleanup failure is an ordinary error in the owner which closed us.
    error.closing = false;
    Err(error)
}

struct State<T> {
    output: RefCell<Option<Result<T, Failure>>>,
    waiter: RefCell<Option<Waiter>>,
    release: fn(T) -> Result<(), Failure>,
}

struct Frame<T, F> {
    state: State<T>,
    future: RefCell<Option<F>>,
}

trait Producer<T>: Runnable {
    fn state(&self) -> &State<T>;
}

impl<T, F: Future<Output = Result<T, Failure>>> Producer<T> for Frame<T, F> {
    fn state(&self) -> &State<T> {
        &self.state
    }
}

impl<T, F: Future<Output = Result<T, Failure>>> Runnable for Frame<T, F> {
    fn step(&self, cx: &mut Context<'_>) -> bool {
        let mut slot = self.future.borrow_mut();
        // The Rc keeps the frame in place. This exclusive borrow exposes
        // only a pinned projection. Setting None drops the future in place.
        let mut pinned = unsafe { Pin::new_unchecked(&mut *slot) };
        let Some(future) = pinned.as_mut().as_pin_mut() else {
            return true;
        };
        let Poll::Ready(result) = future.poll(cx) else {
            return false;
        };
        pinned.set(None);
        self.state.output.replace(Some(result));
        let waiter = self.state.waiter.take();
        if let Some(waker) = waiter {
            waker.wake();
        }
        true
    }

    fn finish(&self) -> Result<(), Failure> {
        // A suspended future may hold an exclusive loan into itself.
        // Inspect the option only through step's pinned projection. Step
        // also reports completion without polling an already empty slot.
        if !close_poll(|| self.step(&mut Context::from_waker(Waker::noop()))) {
            panic!("task suspended during close");
        }
        match self.state.output.take() {
            None => Ok(()),
            Some(Ok(value)) => (self.state.release)(value),
            Some(Err(error)) => close_result(error),
        }
    }
}

pub struct Task<T: 'static> {
    turns: Weak<Loop>,
    id: usize,
    frame: Option<Rc<dyn Producer<T>>>,
}

pub fn begin<T: 'static>(
    future: impl Future<Output = Result<T, Failure>> + 'static,
    release: fn(T) -> Result<(), Failure>,
    place: &'static str,
) -> Result<Task<T>, Failure> {
    let turns = Loop::current(place)?;
    let state = State {
        output: RefCell::new(None),
        waiter: RefCell::new(None),
        release,
    };
    let frame = Rc::new(Frame {
        state,
        future: RefCell::new(Some(future)),
    });
    let _restore = Restore(CLOSING.replace(false));
    let id = turns.register(frame.clone());
    Ok(Task {
        turns: Rc::downgrade(&turns),
        id,
        frame: Some(frame),
    })
}

impl<T> Task<T> {
    pub async fn wait(mut self) -> Result<T, Failure> {
        poll_fn(|cx| {
            if closing() {
                let mut error = self.finish().err().unwrap_or_else(Failure::close);
                error.closing = true;
                return Poll::Ready(Err(error));
            }
            let state = self.frame.as_ref().unwrap().state();
            let output = state.output.take();
            if let Some(result) = output {
                self.frame = None;
                Poll::Ready(result)
            } else {
                let Some(turns) = self.turns.upgrade() else {
                    return Poll::Ready(Err(Failure::new(
                        crate::Text::literal("Task loop ended"),
                        "wait",
                    )));
                };
                state.waiter.replace(Some(turns.waiter(cx)));
                Poll::Pending
            }
        })
        .await
    }

    pub fn background(mut self, place: &'static str) -> Result<(), Failure> {
        let turns = Loop::current(place)?;
        if !self.turns.ptr_eq(&Rc::downgrade(&turns)) {
            return Err(Failure::new(
                crate::Text::literal("Task belongs to another loop"),
                place,
            ));
        }
        turns.detach(self.id, self.frame.take().unwrap());
        Ok(())
    }

    fn finish(&mut self) -> Result<(), Failure> {
        let Some(frame) = self.frame.take() else {
            return Ok(());
        };
        if let Some(turns) = self.turns.upgrade() {
            turns.forget(self.id);
        }
        frame.finish()
    }

    pub fn close(mut self) -> Result<(), Failure> {
        self.finish()
    }
}

impl<T> Drop for Task<T> {
    fn drop(&mut self) {
        if let Err(error) = self.finish() {
            eprintln!("{error}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::turns::drive;

    #[test]
    fn local_waiter_preserves_a_combinators_distinct_waker() {
        drive(poll_fn(|cx| {
            let owner = Loop::current("test").unwrap();
            assert!(matches!(owner.waiter(cx), Waiter::Local(_, 0)));
            let other = Context::from_waker(Waker::noop());
            assert!(matches!(owner.waiter(&other), Waiter::Other(_)));
            Poll::Ready(Ok(()))
        })).unwrap();
    }

    #[test]
    fn internal_waiter_does_not_keep_a_dead_loop_alive() {
        let result = drive(async {
            let task = begin(
                poll_fn(|_| {
                    if closing() {
                        Poll::Ready(Err(Failure::close()))
                    } else {
                        Poll::Pending
                    }
                }),
                |_: ()| Ok(()),
                "test",
            )?;
            task.wait().await
        });
        assert!(result.is_err());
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
                    })
                    .await;
                    events.set(2);
                    Ok(())
                },
                |_| Ok(()),
                "test",
            )?;
            assert_eq!(seen.get(), 1);
            task.background("test")
        })
        .unwrap();
        assert_eq!(seen.get(), 2);
    }

    #[test]
    fn ready_and_close() {
        drive(async {
            let task = begin(async { Ok(9) }, |_| Ok(()), "test")?;
            assert_eq!(task.wait().await?, 9);
            let pending = begin(
                poll_fn(|_| {
                    if closing() {
                        Poll::Ready(Err(Failure::close()))
                    } else {
                        Poll::Pending
                    }
                }),
                |_: ()| Ok(()),
                "test",
            )?;
            pending.close()
        })
        .unwrap();
    }
}

impl<T> crate::Release for Task<T> {
    fn release(self) { self.close().expect("infallible task close"); }
}

impl<T> crate::TryRelease for Task<T> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}
