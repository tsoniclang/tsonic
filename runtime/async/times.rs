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

struct Entry {
    handler: RefCell<Handler>,
    when: Cell<Option<Instant>>,
    cancelled: Cell<bool>,
    activity: bool,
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

impl Timer {
    pub fn refresh(&self, delay: Duration) {
        let Some(times) = self.times.upgrade() else { return };
        let entry = times.active.borrow().get(&self.id).cloned();
        if let Some(entry) = entry {
            if !entry.activity && !entry.cancelled.get() { times.queue(self.id, &entry, delay); }
        }
    }

    pub fn cancel(&self) {
        let Some(times) = self.times.upgrade() else { return };
        if let Some(entry) = times.active.borrow().get(&self.id) {
            if !entry.cancelled.replace(true) {
                entry.when.set(None);
                times.retired.borrow_mut().push(self.id);
            }
        }
    }
}

impl Times {
    pub fn add(self: &Rc<Self>, delay: Duration, handler: Handler, activity: bool) -> Timer {
        let id = self.next.get();
        self.next.set(id.checked_add(1).unwrap_or_else(|| std::process::abort()));
        let entry = Rc::new(Entry {
            handler: RefCell::new(handler),
            when: Cell::new(None),
            cancelled: Cell::new(false),
            activity,
        });
        self.active.borrow_mut().insert(id, entry.clone());
        self.queue(id, &entry, delay);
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
        let result = (entry.handler.borrow_mut())();
        if !entry.cancelled.get() {
            if result.is_ok() && (entry.activity || entry.when.get().is_some()) { return Ok(()); }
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

    pub fn finish(&self) -> Result<(), Failure> {
        let mut result = Ok(());
        loop {
            let entries = std::mem::take(&mut *self.active.borrow_mut());
            if !entries.is_empty() {
                drop(entries);
                continue;
            }
            let Some(action) = self.endings.borrow_mut().pop() else { return result };
            crate::remember(&mut result, action());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn activity_holds_captures_without_rescheduling() {
        for cancel in [false, true] {
            let times = Rc::new(Times::default());
            let token = Rc::new(Cell::new(false));
            let seen = Rc::downgrade(&token);
            let handle = times.add(Duration::ZERO, Box::new(move || {
                assert!(!token.replace(true));
                Ok(None)
            }), true);
            times.fire().unwrap();
            assert!(seen.upgrade().unwrap().get());
            handle.refresh(Duration::ZERO);
            assert!(times.deadline().is_none());
            if cancel {
                handle.cancel();
                times.retire();
            } else {
                times.finish().unwrap();
            }
            assert!(seen.upgrade().is_none());
        }
    }

    #[test]
    fn failed_activity_releases_captures() {
        let times = Rc::new(Times::default());
        let token = Rc::new(());
        let seen = Rc::downgrade(&token);
        times.add(Duration::ZERO, Box::new(move || {
            let _ = &token;
            Err(Failure::new(crate::Text::literal("activity"), "test"))
        }), true);
        assert!(times.fire().is_err());
        assert!(seen.upgrade().is_none());
        assert!(times.deadline().is_none());
    }
}
