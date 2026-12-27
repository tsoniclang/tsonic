use crate::{events, Failure, Text, inbox::{Inbox, Ready}, times::Times};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, VecDeque};
use std::future::Future;
use std::pin::pin;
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

    fn settle(&self, failed: bool, ended: &mut Result<(), Failure>) {
        loop {
            crate::remember(ended, self.reports());
            if self.detached.borrow().is_empty() { return; }
            if !failed && ended.is_ok() {
                crate::remember(ended, self.run(std::future::ready(Ok(()))));
            } else {
                let batch = self.detached.take();
                for (id, owner) in batch {
                    self.forget(id);
                    crate::remember(ended, events::offer(owner.finish(), true));
                }
            }
        }
    }

    fn run<T>(&self, entry: impl Future<Output = Result<T, Failure>>) -> Result<T, Failure> {
        let mut entry = pin!(entry);
        let mut output = None;
        let mut ready = Ready::Task(0);
        loop {
            match ready {
                Ready::Task(0) => {
                    if output.is_none() {
                        if let Poll::Ready(result) = self.poll(0, |cx| entry.as_mut().poll(cx)) {
                            output = Some(result?);
                        }
                    }
                }
                Ready::Task(id) => events::offer(self.turn(id), true)?,
                Ready::Watch(id) => events::offer(self.poller.fire(self, id), false)?,
                Ready::Timer => events::offer(self.times.fire(), false)?,
            }
            self.times.retire();
            self.reports()?;
            if self.detached.borrow().is_empty() {
                if let Some(value) = output.take() { return Ok(value); }
            }
            ready = self.inbox.next(self.times.deadline(), ready, &self.poller)
                .map_err(|error| crate::fault::from_native(error, "poll"))?;
        }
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
    // Finishing one owner can install more work or handlers. Keep the
    // loop and its listener installed until the last such end has run.
    let mut ended = Ok(());
    let mut status = None;
    let mut hooks = program;
    turns.settle(result.is_err(), &mut ended);
    if program {
        if result.is_ok() && ended.is_ok() {
            crate::remember(&mut ended, events::before());
            turns.settle(false, &mut ended);
        }
        let failed = result.is_err() || ended.is_err();
        crate::remember(&mut ended, events::exit(failed));
        status = events::status();
    }
    loop {
        turns.settle(result.is_err(), &mut ended);
        if turns.poller.finish_one(&turns) { continue; }
        if let Some(end) = turns.times.finish_one() {
            crate::remember(&mut ended, end);
            continue;
        }
        if !hooks { break; }
        hooks = false;
        events::uninstall();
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
    fn entry_cleanup_overrides_background_failure() {
        use crate::task::{self, Delivery::*};
        let result = drive(crate::start::checked(|| async {
            let detached = task::begin(
                async { Failed(Failure::new(Text::literal("first"), "detached")) },
                |_: ()| Ok(()), "start",
            ).unwrap();
            detached.background("background").unwrap();
            poll_fn(|cx| {
                if !task::closing(cx) { return Poll::Pending; }
                Poll::Ready(Closed(Err(Failure::new(Text::literal("last"), "cleanup"))))
            }).await
        }, "main"));
        assert_eq!(result.unwrap_err().place(), "cleanup");
    }

    #[test]
    #[cfg_attr(miri, ignore = "uses a native thread park")]
    fn a_stalled_entry_stays_pending_until_an_inbox_notification() {
        let mut first = true;
        drive(poll_fn(|_| {
            if std::mem::take(&mut first) {
                let inbox = Loop::current("test").unwrap().inbox.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(10));
                    inbox.send(0);
                });
                Poll::Pending
            } else {
                Poll::Ready(Ok(()))
            }
        })).unwrap();
    }
}
