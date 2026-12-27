use crate::{events, Failure, Text, inbox::{Inbox, Ready}, times::Times};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, VecDeque};
use std::future::Future;
use std::pin::{Pin, pin};
use std::rc::{Rc, Weak};
use std::sync::Arc;
use std::task::{Context, Poll, Waker};

pub(crate) trait Runnable {
    fn step(&self, cx: &mut Context<'_>) -> bool;
    fn finish(&self) -> Result<(), Failure>;
}

thread_local! {
    static CURRENT: RefCell<Weak<Loop>> = const { RefCell::new(Weak::new()) };
}

pub(crate) struct Loop {
    pub inbox: Arc<Inbox>,
    pub poller: crate::poller::Poller,
    pub times: Rc<Times>,
    unhandled: RefCell<VecDeque<(Failure, bool)>>,
    next: Cell<usize>,
    polling: Cell<Option<(usize, *const Waker)>>,
    tasks: RefCell<HashMap<usize, Weak<dyn Runnable>>>,
    detached: RefCell<HashMap<usize, Rc<dyn Runnable>>>,
}

pub fn idle_time() -> std::time::Duration {
    CURRENT.with_borrow(Weak::upgrade).map_or(std::time::Duration::ZERO, |owner| owner.poller.idle.get())
}

impl Loop {
    pub fn current(place: &'static str) -> Result<Rc<Self>, Failure> {
        CURRENT
            .with_borrow(Weak::upgrade)
            .ok_or_else(|| Failure::new(Text::literal("This thread runs no tasks"), place))
    }

    fn install() -> Result<Rc<Self>, Failure> {
        let turns = Rc::new(Self {
            inbox: Inbox::new(),
            poller: Default::default(),
            times: Rc::new(Times::default()),
            unhandled: RefCell::default(),
            next: Cell::new(1),
            polling: Cell::new(None),
            tasks: RefCell::new(HashMap::new()),
            detached: RefCell::new(HashMap::new()),
        });
        CURRENT.with_borrow_mut(|slot| {
            if slot.upgrade().is_some() {
                return Err(Failure::new(
                    Text::literal("This thread already runs tasks"),
                    "main",
                ));
            }
            *slot = Rc::downgrade(&turns);
            Ok(turns)
        })
    }

    pub fn register(&self, task: Rc<dyn Runnable>) -> usize {
        let id = self.next.get();
        self.next
            .set(id.checked_add(1).unwrap_or_else(|| std::process::abort()));
        self.tasks.borrow_mut().insert(id, Rc::downgrade(&task));
        self.step(id, &*task);
        id
    }

    // A local waiter is a dependency, not an external wake source. A
    // combinator that supplies a different waker must receive that wake.
    pub fn waiter(&self, cx: &Context<'_>) -> Waiter {
        if let Some((id, source)) = self.polling.get() {
            // will_wake can return false even for a clone. The address of
            // the waker lent to this poll is exact and never dereferenced.
            if std::ptr::eq(source, cx.waker()) {
                return Waiter::Local(self.inbox.clone(), id);
            }
        }
        Waiter::Other(cx.waker().clone())
    }

    fn poll<T>(&self, id: usize, action: impl FnOnce(&mut Context<'_>) -> T) -> T {
        let waker = self.inbox.waker(id);
        let previous = self.polling.replace(Some((id, &raw const waker)));
        let answer = action(&mut Context::from_waker(&waker));
        self.polling.replace(previous);
        answer
    }

    fn step(&self, id: usize, task: &dyn Runnable) -> bool {
        let done = self.poll(id, |cx| task.step(cx));
        if done {
            self.forget(id);
        }
        done
    }

    pub fn forget(&self, id: usize) {
        self.tasks.borrow_mut().remove(&id);
    }

    pub fn detach(&self, id: usize, task: Rc<dyn Runnable>) {
        self.detached.borrow_mut().insert(id, task);
        if !self.tasks.borrow().contains_key(&id) {
            self.inbox.send(id);
        }
    }

    pub fn unhandled(&self, error: Failure) {
        self.report(error, false);
    }

    pub fn report(&self, error: Failure, task: bool) {
        self.unhandled.borrow_mut().push_back((error, task));
    }

    fn reports(&self) -> Result<(), Failure> {
        let mut result = Ok(());
        loop {
            let next = self.unhandled.borrow_mut().pop_front();
            let Some((error, task)) = next else { return result };
            crate::remember(&mut result, events::offer(Err(error), task));
        }
    }

    fn turn(&self, id: usize) -> Result<(), Failure> {
        let active = self.tasks.borrow().get(&id).and_then(Weak::upgrade);
        if let Some(task) = active {
            if !self.step(id, &*task) {
                return Ok(());
            }
        }
        let owner = self.detached.borrow_mut().remove(&id);
        if let Some(owner) = owner {
            owner.finish()?;
        }
        Ok(())
    }

    fn drain(&self, result: &mut Result<(), Failure>) {
        loop {
            let id = self.detached.borrow().keys().next().copied();
            let Some(id) = id else { return };
            let owner = self.detached.borrow_mut().remove(&id).unwrap();
            self.forget(id);
            crate::remember(result, owner.finish());
        }
    }

    // A detached failure or loss of the last wake source interrupts a
    // pending entry. Poll its pinned frame under the close signal before
    // draining detached owners. Never poll an already completed entry.
    fn interrupt<T>(&self, entry: Pin<&mut impl Future<Output = Result<T, Failure>>>, error: Failure) -> Failure {
        let result = crate::task::close_poll(|| self.poll(0, |cx| entry.poll(cx)));
        if let Poll::Ready(Err(cleanup)) = result {
            if let Err(last) = crate::task::close_result(cleanup) {
                return last;
            }
        }
        // A foreign future may have no Tsonic close protocol.
        error
    }

    fn run<T>(&self, entry: impl Future<Output = Result<T, Failure>>) -> Result<T, Failure> {
        let mut entry = pin!(entry);
        let mut output = None;
        let mut ready = Ready::Task(0);
        let failure = loop {
            match ready {
                Ready::Task(0) => {
                    if output.is_none() {
                        if let Poll::Ready(result) = self.poll(0, |cx| entry.as_mut().poll(cx)) {
                            output = Some(result?);
                        }
                    }
                }
                Ready::Task(id) => if let Err(error) = events::offer(self.turn(id), true) { break error; },
                Ready::Watch(id) => if let Err(error) = events::offer(self.poller.fire(self, id), false) { break error; },
                Ready::Timer => if let Err(error) = events::offer(self.times.fire(), false) { break error; },
            }
            self.times.retire();
            if let Err(error) = self.reports() { break error; }
            if output.is_some() && self.detached.borrow().is_empty() {
                return Ok(output.take().unwrap());
            }
            ready = match self.inbox.next(self.times.deadline(), ready, &self.poller) {
                Ok(Some(next)) => next,
                Ok(None) => break Failure::new(Text::literal("No task can wake this thread"), "main"),
                Err(error) => break crate::fault::from_native(error, "poll"),
            };
        };
        if output.is_some() { return Err(failure); }
        Err(self.interrupt(entry.as_mut(), failure))
    }
}

pub(crate) enum Waiter {
    Local(Arc<Inbox>, usize),
    Other(Waker),
}

impl Waiter {
    pub fn wake(self) {
        match self {
            Self::Local(inbox, id) => inbox.send(id),
            Self::Other(waker) => waker.wake(),
        }
    }
}

pub fn drive<T>(entry: impl Future<Output = Result<T, Failure>>) -> Result<T, Failure> {
    let turns = Loop::install()?;
    finish(turns, entry, false)
}

pub(crate) fn program(entry: impl Future<Output = Result<(), Failure>>) -> Result<(), Failure> {
    let turns = Loop::install()?;
    events::install();
    finish(turns, async move { events::offer(entry.await, false) }, true)
}

fn finish<T>(turns: Rc<Loop>, entry: impl Future<Output = Result<T, Failure>>, program: bool) -> Result<T, Failure> {
    let result = turns.run(entry);
    // A finalizer may register another handler or detach a task. Close
    // these owners before uninstalling the loop, without polling for work.
    let mut ended = Ok(());
    let mut status = None;
    if program {
        crate::remember(&mut ended, turns.reports());
        if result.is_ok() && ended.is_ok() {
            crate::remember(&mut ended, events::before());
            crate::remember(&mut ended, turns.reports());
        }
        let failed = result.is_err() || ended.is_err();
        crate::remember(&mut ended, events::exit(failed));
        status = events::status();
    }
    loop {
        turns.drain(&mut ended);
        turns.poller.finish(&turns);
        crate::remember(&mut ended, turns.times.finish());
        crate::remember(&mut ended, turns.reports());
        if !turns.poller.active() && turns.detached.borrow().is_empty() { break; }
    }
    if program { events::set_status(status); }
    CURRENT.with_borrow_mut(|slot| *slot = Weak::new());
    ended?;
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::future::poll_fn;

    #[test]
    fn wake_during_poll() {
        let mut first = true;
        let answer = drive(poll_fn(|cx| {
            if std::mem::take(&mut first) {
                cx.waker().wake_by_ref();
                Poll::Pending
            } else {
                Poll::Ready(Ok(42))
            }
        }));
        assert_eq!(answer.unwrap(), 42);
    }

    #[test]
    fn no_source() {
        assert!(drive(std::future::pending::<Result<(), Failure>>()).is_err());
    }
}

#[cfg(test)]
mod interrupted {
    use super::*;
    use crate::task;
    use std::future::poll_fn;

    #[test]
    fn stalled_entry_is_closed_in_place() {
        let polls = Cell::new(0);
        let result: Result<(), Failure> = drive(poll_fn(|_| {
            polls.set(polls.get() + 1);
            if task::closing() { Poll::Ready(Err(Failure::close())) } else { Poll::Pending }
        }));
        assert_eq!(result.unwrap_err().place(), Some("main"));
        assert_eq!(polls.get(), 2);
        assert!(!task::closing());
    }

    #[test]
    fn entry_cleanup_overrides_background_failure() {
        let result: Result<(), Failure> = drive(async {
            let detached = task::begin(
                async { Err(Failure::new(Text::literal("first"), "detached")) },
                |_: ()| Ok(()), "start",
            )?;
            detached.background("background")?;
            poll_fn(|_| {
                if !task::closing() { return Poll::Pending; }
                let mut last = Failure::new(Text::literal("last"), "cleanup");
                last.closing = true;
                Poll::Ready(Err(last))
            }).await
        });
        let error = result.unwrap_err();
        assert_eq!(error.place(), Some("cleanup"));
        assert!(!error.closing);
        assert!(!task::closing());
    }
}
