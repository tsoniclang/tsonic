#![forbid(unsafe_code)]

// Only the loop holds a strong reference to a registration. Removing a
// deadline never destroys the handler while a table borrow is live.
use crate::Failure;
use std::cell::{Cell, RefCell};
use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};
use std::rc::{Rc, Weak};
use std::time::{Duration, Instant};

type Handler = Box<dyn FnMut() -> Result<Option<Duration>, Failure>>;
type Ending = Box<dyn FnOnce() -> Result<(), Failure>>;

#[derive(Clone, Copy)]
pub(crate) enum Schedule {
    After(Duration),
    Activity,
    Turn,
}

struct Entry {
    handler: RefCell<Handler>,
    when: Cell<Option<Instant>>,
    cancelled: Cell<bool>,
    schedule: Schedule,
}

#[derive(Default)]
pub(crate) struct Times {
    next: Cell<usize>,
    active: RefCell<HashMap<usize, Rc<Entry>>>,
    heap: RefCell<BinaryHeap<Reverse<(Instant, usize)>>>,
    retired: RefCell<Vec<usize>>,
    endings: RefCell<Vec<Ending>>,
}

#[derive(Clone)]
pub struct Timer {
    times: Weak<Times>,
    id: usize,
}

impl PartialEq for Timer {
    fn eq(&self, other: &Self) -> bool {
        self.id == other.id && self.times.ptr_eq(&other.times)
    }
}

impl Timer {
    pub fn refresh(&self, delay: Duration) {
        let Some(times) = self.times.upgrade() else { return };
        let entry = times.active.borrow().get(&self.id).cloned();
        if let Some(entry) = entry {
            if entry.cancelled.get() { return; }
            match entry.schedule {
                Schedule::Activity => {}
                Schedule::Turn if entry.when.get().is_some() => {}
                _ => times.queue(self.id, &entry, delay),
            }
        }
    }

    pub fn cancel(&self) {
        let Some(times) = self.times.upgrade() else { return };
        let entry = times.active.borrow().get(&self.id).cloned();
        if let Some(entry) = entry {
            if entry.cancelled.replace(true) { return; }
            entry.when.set(None);
            if matches!(entry.schedule, Schedule::Turn) {
                // The local reference outlives the table borrow. A capture may cancel another turn.
                times.active.borrow_mut().remove(&self.id);
            } else {
                times.retired.borrow_mut().push(self.id);
            }
        }
    }
}

impl Times {
    pub fn add(self: &Rc<Self>, schedule: Schedule, handler: Handler) -> Timer {
        let id = self.next.get();
        self.next.set(id.checked_add(1).unwrap_or_else(|| std::process::abort()));
        let entry = Rc::new(Entry {
            handler: RefCell::new(handler),
            when: Cell::new(None),
            cancelled: Cell::new(false),
            schedule,
        });
        self.active.borrow_mut().insert(id, entry.clone());
        match schedule {
            Schedule::After(delay) => self.queue(id, &entry, delay),
            Schedule::Activity => self.queue(id, &entry, Duration::ZERO),
            Schedule::Turn => {}
        }
        Timer { times: Rc::downgrade(self), id }
    }

    fn queue(&self, id: usize, entry: &Entry, delay: Duration) {
        let now = Instant::now();
        let when = now.checked_add(delay).unwrap_or_else(|| std::process::abort());
        if entry.when.replace(Some(when)) == Some(when) { return; }
        let mut heap = self.heap.borrow_mut();
        heap.push(Reverse((when, id)));
        let active = self.active.borrow();
        if heap.len() > active.len().saturating_mul(2).saturating_add(32) {
            heap.clear();
            heap.extend(active.iter().filter_map(|(&id, entry)| Some(Reverse((entry.when.get()?, id)))));
        }
    }

    pub fn deadline(&self) -> Option<Instant> {
        let active = self.active.borrow();
        let mut heap = self.heap.borrow_mut();
        while let Some(&Reverse((when, id))) = heap.peek() {
            if active.get(&id).is_some_and(|entry| entry.when.get() == Some(when)) {
                return Some(when);
            }
            heap.pop();
        }
        None
    }

    pub fn retire(&self) {
        loop {
            let Some(id) = self.retired.borrow_mut().pop() else { break };
            let removed = self.active.borrow_mut().remove(&id);
            drop(removed);
        }
    }

    // A refresh during the call takes precedence over its return delay.
    // Cancellation or an error always wins.
    pub fn fire(&self) -> Result<(), Failure> {
        let Reverse((_, id)) = self.heap.borrow_mut().pop().expect("ready timer");
        let entry = self.active.borrow()[&id].clone();
        entry.when.set(None);
        if matches!(entry.schedule, Schedule::Turn) {
            self.active.borrow_mut().remove(&id);
        }
        let result = (entry.handler.borrow_mut())();
        if !entry.cancelled.get() {
            if result.is_ok() && (matches!(entry.schedule, Schedule::Activity) || entry.when.get().is_some()) { return Ok(()); }
            if let Ok(Some(delay)) = result {
                self.queue(id, &entry, delay);
                return Ok(());
            }
        }
        self.active.borrow_mut().remove(&id);
        result.map(|_| ())
    }

    pub fn at_end(&self, action: Ending) {
        self.endings.borrow_mut().push(action);
    }

    // Return to the loop before retiring a registration made by an end.
    pub fn finish_one(&self) -> Option<Result<(), Failure>> {
        let id = self.active.borrow().keys().next().copied();
        if let Some(id) = id {
            let entry = self.active.borrow_mut().remove(&id);
            drop(entry);
            return Some(Ok(()));
        }
        let action = self.endings.borrow_mut().pop()?;
        Some(action())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dormant_turns_retire_in_the_live_loop() {
        let times = Rc::new(Times::default());
        for _ in 0..1024 {
            let token = Rc::new(());
            let seen = Rc::downgrade(&token);
            let handle = times.add(Schedule::Turn, Box::new(move || {
                let _ = &token;
                panic!("cancelled turn")
            }));
            handle.cancel();
            assert!(seen.upgrade().is_none());
        }
        assert!(times.active.borrow().is_empty());
        assert!(times.retired.borrow().is_empty());
        assert!(times.deadline().is_none());
    }

    #[test]
    fn a_turn_runs_only_after_refresh_and_only_once() {
        let times = Rc::new(Times::default());
        let called = Rc::new(Cell::new(false));
        let flag = called.clone();
        let turn = times.add(Schedule::Turn, Box::new(move || {
            assert!(!flag.replace(true));
            Ok(None)
        }));
        assert!(times.deadline().is_none());
        turn.refresh(Duration::ZERO);
        turn.refresh(Duration::ZERO);
        times.fire().unwrap();
        turn.refresh(Duration::ZERO);
        assert!(called.get());
        assert!(times.deadline().is_none());
        assert!(times.active.borrow().is_empty());
    }

    #[test]
    fn activity_holds_captures_without_rescheduling() {
        for cancel in [false, true] {
            let times = Rc::new(Times::default());
            let token = Rc::new(Cell::new(false));
            let seen = Rc::downgrade(&token);
            let handle = times.add(Schedule::Activity, Box::new(move || {
                assert!(!token.replace(true));
                Ok(None)
            }));
            times.fire().unwrap();
            assert!(seen.upgrade().unwrap().get());
            handle.refresh(Duration::ZERO);
            assert!(times.deadline().is_none());
            if cancel {
                handle.cancel();
                times.retire();
            } else {
                times.finish_one().unwrap().unwrap();
            }
            assert!(seen.upgrade().is_none());
        }
    }

    #[test]
    fn failed_activity_releases_captures() {
        let times = Rc::new(Times::default());
        let token = Rc::new(());
        let seen = Rc::downgrade(&token);
        times.add(Schedule::Activity, Box::new(move || {
            let _ = &token;
            Err(Failure::new(crate::Text::literal("activity"), "test"))
        }));
        assert!(times.fire().is_err());
        assert!(seen.upgrade().is_none());
        assert!(times.deadline().is_none());
    }
}
