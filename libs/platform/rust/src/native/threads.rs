use std::cell::UnsafeCell;
use std::collections::VecDeque;
use std::mem::ManuallyDrop;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering::Relaxed};
use std::sync::{Condvar, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use tsonic_runtime::Failure;

pub struct Handle(JoinHandle<Result<(), Failure>>);

impl Handle {
    pub fn join(self) -> Result<(), Failure> {
        self.0.join().unwrap_or_else(|panic| std::panic::resume_unwind(panic))
    }
}

pub fn start(job: impl FnOnce() -> Result<(), Failure> + Send + 'static) -> Result<Handle, Failure> {
    thread::Builder::new().spawn(move || tsonic_runtime::native(|| {
        let outcome = job();
        crate::r#loop::endthread()?;
        outcome
    })).map(Handle).map_err(|error| Failure::from_io(error, "start"))
}

// The worker pool moves here from runtime/async/pool.rs at the library cut.
// Completion belongs to the submitted job. It carries no local executor.
type Job = Box<dyn FnOnce() -> Result<(), Failure> + Send>;
struct Pool {
    workers: usize,
    idle: usize,
    jobs: VecDeque<Job>,
}

static POOL: Mutex<Pool> = Mutex::new(Pool { workers: 0, idle: 0, jobs: VecDeque::new() });
static READY: Condvar = Condvar::new();

fn worker() {
    loop {
        let mut pool = POOL.lock().unwrap();
        while pool.jobs.is_empty() {
            pool.idle += 1;
            pool = READY.wait(pool).unwrap();
            pool.idle -= 1;
        }
        let job = pool.jobs.pop_front().unwrap();
        drop(pool);
        // No caller is left for a failure. A panic here ends the process with its text.
        tsonic_runtime::native(|| if let Err(error) = job() { panic!("{error}") });
    }
}

pub fn submit(job: impl FnOnce() -> Result<(), Failure> + Send + 'static) -> Result<(), Failure> {
    let mut pool = POOL.lock().unwrap();
    if pool.jobs.len() >= pool.idle && pool.workers < 4 {
        match thread::Builder::new().spawn(worker) {
            Ok(_) => pool.workers += 1,
            Err(error) if pool.workers == 0 => {
                drop(pool);
                return Err(Failure::from_io(error, "submit"));
            }
            Err(_) => {} // The existing workers can serve the queue.
        }
    }
    pool.jobs.push_back(Box::new(job));
    drop(pool);
    READY.notify_one();
    Ok(())
}

thread_local! { static IDENTITY: u8 = const { 0 }; }

#[inline]
fn current() -> usize { IDENTITY.with(|id| std::ptr::from_ref(id).addr()) }

#[derive(Default)]
pub struct Lock {
    mutex: Mutex<()>,
    identity: AtomicU64,
    holder: AtomicUsize,
    grant: UnsafeCell<Option<ManuallyDrop<MutexGuard<'static, ()>>>>,
}

// SAFETY: moving the owner cannot run the stored guard. Only its acquiring thread may extract it.
unsafe impl Send for Lock {}
// SAFETY: the standard mutex excludes concurrent slot access. The holder only detects reentry.
unsafe impl Sync for Lock {}

impl Lock {
    pub fn new() -> Self { Self::default() }

    fn identity(&self) -> u64 {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        let known = self.identity.load(Relaxed);
        if known != 0 { return known; }
        // The key records identity only. The mutex orders the protected data.
        let key = NEXT.fetch_update(Relaxed, Relaxed, |n| n.checked_add(1))
            .unwrap_or_else(|_| crate::diagnostics::damaged("Lock identities exhausted"));
        match self.identity.compare_exchange(0, key, Relaxed, Relaxed) {
            Ok(_) => key,
            Err(existing) => existing,
        }
    }

    #[inline]
    fn keep(&self, guard: MutexGuard<'_, ()>) {
        // SAFETY: only this mutex's guard enters the slot. Extraction restores the lock lifetime.
        let kept = unsafe { std::mem::transmute::<MutexGuard<'_, ()>, MutexGuard<'static, ()>>(guard) };
        // SAFETY: the acquired mutex grants this thread exclusive access to its empty slot.
        unsafe { *self.grant.get() = Some(ManuallyDrop::new(kept)) };
        self.holder.store(current(), Relaxed);
    }

    #[inline]
    pub fn enter(&self) -> bool {
        if self.holder.load(Relaxed) == current() { return false; }
        self.keep(self.mutex.lock().unwrap());
        true
    }

    // SAFETY: the caller holds the current grant at its original address.
    #[inline]
    unsafe fn take(&self) -> MutexGuard<'_, ()> {
        debug_assert_eq!(self.holder.load(Relaxed), current());
        // SAFETY: only the owning thread removes its own guard, before unlocking the mutex.
        let held = unsafe { (*self.grant.get()).take().unwrap() };
        self.holder.store(0, Relaxed);
        ManuallyDrop::into_inner(held)
    }

    /// # Safety
    /// Return the calling thread's grant once, with the lock unmoved since enter.
    #[inline]
    pub unsafe fn leave(&self) {
        // SAFETY: the caller returns its current grant at the same lock identity.
        drop(unsafe { self.take() });
    }
}

#[derive(Default)]
pub struct WaitSet {
    ready: Condvar,
    bound: AtomicU64,
}

impl WaitSet {
    pub fn new() -> Self { Self::default() }

    /// # Safety
    /// Hold the grant of an unmoved lock and end its content loans before waiting.
    pub unsafe fn wait(&self, lock: &Lock) -> bool {
        let id = lock.identity();
        if let Err(bound) = self.bound.compare_exchange(0, id, Relaxed, Relaxed) {
            if bound != id { return false; }
        }
        // SAFETY: the caller holds this lock's grant, which wait atomically relinquishes.
        let guard = unsafe { lock.take() };
        lock.keep(self.ready.wait(guard).unwrap_or_else(|poisoned| poisoned.into_inner()));
        true
    }

    #[allow(non_snake_case)]
    pub fn notifyOne(&self) { self.ready.notify_one(); }

    #[allow(non_snake_case)]
    pub fn notifyAll(&self) { self.ready.notify_all(); }
}
