// Keys are supplied by the checked slot call. A reservation owns the
// pending entry until it publishes or rolls back, never a table lock.
use crate::allocation::Allocation;
use std::cell::RefCell;
use std::collections::HashMap;
use std::marker::PhantomData;
use std::ptr::NonNull;
use std::rc::Rc;
use std::sync::{Condvar, LazyLock, Mutex};
use std::thread::{self, ThreadId};
use tsonic_runtime::{Failure, Text, remember};

fn failed(message: &'static str) -> Failure { Failure::new(Text::literal(message), "reserve") }

struct ProcessRoot(NonNull<()>);
// SAFETY: only a Send + Sync header and payload can enter this permanent table.
unsafe impl Send for ProcessRoot {}

enum ProcessEntry {
    Initializing(ThreadId),
    Published(ProcessRoot),
}

static PROCESS: LazyLock<Mutex<HashMap<u32, ProcessEntry>>> = LazyLock::new(Mutex::default);
static PUBLISHED: Condvar = Condvar::new();

pub struct ProcessReservation<H, T> {
    key: u32,
    current: Option<Allocation<H, T>>,
    local: PhantomData<Rc<()>>,
}

/// # Safety
/// A key must always name exactly the same closed header and payload.
pub unsafe fn reserve_process<H: Send + Sync, T: Send + Sync>(_: impl Sized, key: u32)
    -> Result<ProcessReservation<H, T>, Failure>
{
    let me = thread::current().id();
    let mut entries = PROCESS.lock().unwrap();
    let current = loop {
        match entries.get(&key) {
            Some(ProcessEntry::Published(root)) => break Some(Allocation::from_slot(root.0)),
            Some(ProcessEntry::Initializing(owner)) if *owner == me => {
                return Err(failed("Recursive process slot initialization"));
            }
            Some(ProcessEntry::Initializing(_)) => entries = PUBLISHED.wait(entries).unwrap(),
            None => {
                entries.try_reserve(1).map_err(|_| failed("Process slot allocation failed"))?;
                entries.insert(key, ProcessEntry::Initializing(me));
                break None;
            }
        }
    };
    Ok(ProcessReservation { key, current, local: PhantomData })
}

impl<H: Send + Sync, T: Send + Sync> ProcessReservation<H, T> {
    pub fn current(&self) -> Option<Allocation<H, T>> { self.current }

    /// # Safety
    /// Publish into a vacant slot and retain the allocation for process lifetime.
    pub unsafe fn publish(mut self, id: Allocation<H, T>) {
        assert!(self.current.is_none());
        let mut entries = PROCESS.lock().unwrap();
        *entries.get_mut(&self.key).unwrap() = ProcessEntry::Published(ProcessRoot(id.erased()));
        self.current = Some(id);
        PUBLISHED.notify_all();
    }
}

impl<H, T> Drop for ProcessReservation<H, T> {
    fn drop(&mut self) {
        if self.current.is_none() {
            PROCESS.lock().unwrap().remove(&self.key);
            PUBLISHED.notify_all();
        }
    }
}

type Retire = Box<dyn FnOnce(&Executor) -> Result<(), Failure>>;

#[derive(Default)]
struct Slots {
    entries: HashMap<u32, Option<NonNull<()>>>,
    retirement: Vec<Retire>,
    closed: bool,
}

type Local = Rc<RefCell<Slots>>;

impl Slots {
    fn reserve(&mut self, key: u32) -> Result<Option<NonNull<()>>, Failure> {
        if self.closed { return Err(failed("Closed slot scope")); }
        if let Some(current) = self.entries.get(&key) {
            return current.map(Some).ok_or_else(|| failed("Recursive slot initialization"));
        }
        self.entries.try_reserve(1).map_err(|_| failed("Slot allocation failed"))?;
        // Nested initializers can publish before this one. Reserve for all
        // outstanding jobs now so publication cannot fail.
        let pending = self.entries.len() - self.retirement.len();
        self.retirement.try_reserve(pending + 1).map_err(|_| failed("Slot retirement allocation failed"))?;
        self.entries.insert(key, None);
        Ok(None)
    }

    fn detach(&mut self) -> Vec<Retire> {
        self.closed = true;
        self.entries.clear();
        std::mem::take(&mut self.retirement)
    }
}

fn close(local: &Local, executor: &Executor) -> Result<(), Failure> {
    let jobs = local.borrow_mut().detach();
    let mut result = Ok(());
    for retire in jobs.into_iter().rev() { remember(&mut result, retire(executor)); }
    result
}

struct ThreadSlots(Local);

impl ThreadSlots {
    // A checked thread job needs no executor. The input has the form of every kept job.
    fn close(&self) -> Result<(), Failure> { close(&self.0, &Executor::default()) }
}

impl Drop for ThreadSlots {
    fn drop(&mut self) {
        // Foreign threads have no language caller at their TLS destructor.
        if let Err(error) = self.close() { eprintln!("{error}"); }
    }
}

thread_local! {
    static THREAD: ThreadSlots = ThreadSlots(Local::default());
}

pub fn endthread() -> Result<(), Failure> { THREAD.with(ThreadSlots::close) }

// Stored Rust futures retain the same local table. The source driver alone closes it.
#[derive(Clone, Default)]
pub struct Executor(Local);

impl Executor {
    pub fn new() -> Self { Self::default() }
    pub fn enter(&self, body: impl FnOnce(&Self) -> Result<(), Failure>) -> Result<(), Failure> { body(self) }
    pub fn close(&mut self) -> Result<(), Failure> { close(&self.0, self) }
}

pub struct Reservation<H, T> {
    local: Local,
    key: u32,
    current: Option<Allocation<H, T>>,
}

impl<H, T> Reservation<H, T> {
    fn reserve(local: &Local, key: u32) -> Result<Self, Failure> {
        let current = local.borrow_mut().reserve(key)?.map(Allocation::from_slot);
        Ok(Self { local: Rc::clone(local), key, current })
    }

    pub fn current(&self) -> Option<Allocation<H, T>> { self.current }

    /// # Safety
    /// The job must retire this identity once when its scope closes.
    pub unsafe fn publish(
        mut self, id: Allocation<H, T>, retire: impl FnOnce(&Executor) -> Result<(), Failure> + 'static,
    ) {
        assert!(self.current.is_none());
        let mut slots = self.local.borrow_mut();
        *slots.entries.get_mut(&self.key).unwrap() = Some(id.erased());
        slots.retirement.push(Box::new(retire));
        self.current = Some(id);
    }
}

impl<H, T> Drop for Reservation<H, T> {
    fn drop(&mut self) {
        if self.current.is_none() { self.local.borrow_mut().entries.remove(&self.key); }
    }
}

/// # Safety
/// The checked thread slot key fixes both types and its retirement.
pub unsafe fn reserve_thread<H, T>(_: impl Sized, key: u32) -> Result<Reservation<H, T>, Failure> {
    THREAD.with(|slots| Reservation::reserve(&slots.0, key))
}

/// # Safety
/// The checked executor slot key fixes both types and its retirement.
pub unsafe fn reserve_executor<H, T>(_: impl Sized, key: u32, executor: &Executor) -> Result<Reservation<H, T>, Failure> {
    Reservation::reserve(&executor.0, key)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn dedicated_thread_retires_slots_after_success_and_failure() {
        use std::sync::{Arc, atomic::{AtomicUsize, Ordering::SeqCst}};
        for (job_fails, end_fails, expected) in [
            (false, false, None),
            (true, false, Some("job")),
            (false, true, Some("retire")),
            (true, true, Some("retire")),
        ] {
            let count = Arc::new(AtomicUsize::new(0));
            let retired = count.clone();
            let thread = crate::threads::start(move || {
                THREAD.with(|slots| {
                    slots.0.borrow_mut().retirement.push(Box::new(move |_| {
                        retired.fetch_add(1, SeqCst);
                        if end_fails { Err(failed("retire")) } else { Ok(()) }
                    }));
                });
                if job_fails { Err(failed("job")) } else { Ok(()) }
            }).unwrap();
            let outcome = thread.join();
            assert_eq!(outcome.err().map(|e| e.message().as_str().to_owned()).as_deref(), expected);
            assert_eq!(count.load(SeqCst), 1);
        }
    }

    #[test]
    fn future_sees_the_driver_slot_and_its_single_retirement() {
        let mut driver = Executor::new();
        let retained = driver.clone();
        let calls = Rc::new(Cell::new(0));
        let count = calls.clone();
        let address = NonNull::from(calls.as_ref()).cast();
        {
            let mut slots = driver.0.borrow_mut();
            assert_eq!(slots.reserve(7).unwrap(), None);
            slots.entries.insert(7, Some(address));
            slots.retirement.push(Box::new(move |_| {
                count.set(count.get() + 1);
                Ok(())
            }));
        }
        assert_eq!(retained.0.borrow_mut().reserve(7).unwrap(), Some(address));
        driver.close().unwrap();
        assert!(retained.0.borrow_mut().reserve(7).is_err());
        drop(retained);
        assert_eq!(calls.get(), 1);
    }
}
