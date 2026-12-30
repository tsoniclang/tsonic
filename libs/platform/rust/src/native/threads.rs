use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering::Relaxed};
use std::sync::{Condvar, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use tsonic_runtime::{Failure, Text};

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
}

// Both borrows originate at enter. MutexGuard also makes the grant thread-local.
pub struct Grant<'a> {
    lock: &'a Lock,
    held: Option<MutexGuard<'a, ()>>,
}

impl Grant<'_> {
    #[inline]
    pub fn leave(&mut self) {
        if let Some(held) = self.held.take() {
            self.lock.holder.store(0, Relaxed);
            drop(held);
        }
    }
}

impl Drop for Grant<'_> {
    #[inline]
    fn drop(&mut self) { self.leave(); }
}

impl Lock {
    pub fn new() -> Self { Self::default() }

    fn identity(&self, last: &AtomicU64) -> Result<u64, Failure> {
        let known = self.identity.load(Relaxed);
        if known != 0 { return Ok(known); }
        // Only the holder installs the number. The mutex orders accesses to this lock.
        let previous = last.fetch_update(Relaxed, Relaxed, |n| n.checked_add(1))
            .map_err(|_| Failure::new(Text::literal("Lock identities exhausted"), "wait"))?;
        let key = previous + 1;
        self.identity.store(key, Relaxed);
        Ok(key)
    }

    #[inline]
    pub fn enter(&self) -> Result<Grant<'_>, Failure> {
        let thread = current();
        if self.holder.load(Relaxed) == thread {
            return Err(Failure::new(Text::literal("The lock is already held"), "enter"));
        }
        let guard = self.mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        self.holder.store(thread, Relaxed);
        Ok(Grant { lock: self, held: Some(guard) })
    }
}

#[derive(Default)]
pub struct WaitSet {
    ready: Condvar,
    bound: AtomicU64,
}

impl WaitSet {
    pub fn new() -> Self { Self::default() }

    pub fn wait(&self, grant: &mut Grant<'_>) -> Result<bool, Failure> {
        static LAST: AtomicU64 = AtomicU64::new(0);
        if grant.held.is_none() { return Ok(false); }
        let lock = grant.lock;
        let id = lock.identity(&LAST)?;
        if let Err(bound) = self.bound.compare_exchange(0, id, Relaxed, Relaxed) {
            if bound != id { return Ok(false); }
        }
        let held = grant.held.take().unwrap();
        lock.holder.store(0, Relaxed);
        let held = self.ready.wait(held).unwrap_or_else(|poisoned| poisoned.into_inner());
        lock.holder.store(current(), Relaxed);
        grant.held = Some(held);
        Ok(true)
    }

    #[allow(non_snake_case)]
    pub fn notifyOne(&self) { self.ready.notify_one(); }

    #[allow(non_snake_case)]
    pub fn notifyAll(&self) { self.ready.notify_all(); }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn failure_keeps_the_first_grant_and_drop_allows_reentry() {
        let lock = Lock::new();
        let granted = lock.enter().unwrap();
        assert!(lock.enter().is_err());
        drop(granted);
        let mut granted = lock.enter().unwrap();
        granted.leave();
        let next = lock.enter().unwrap();
        drop(granted);
        assert!(lock.enter().is_err());
        drop(next);
    }

    #[test]
    fn last_identity_is_reusable_and_exhaustion_keeps_the_grant() {
        let counter = AtomicU64::new(u64::MAX - 1);
        let first = Lock::new();
        let second = Lock::new();
        let _first = first.enter().unwrap();
        let mut grant = second.enter().unwrap();
        assert_eq!(first.identity(&counter).unwrap(), u64::MAX);
        assert!(second.identity(&counter).is_err());
        assert_eq!(second.identity.load(Relaxed), 0);
        assert_eq!(first.identity(&counter).unwrap(), u64::MAX);
        assert!(second.enter().is_err());
        grant.leave();
        assert!(second.enter().is_ok());
    }

    #[test]
    fn wait_reacquires_the_same_lock_and_rejects_a_different_one() {
        let set = WaitSet::new();
        let lock = Lock::new();
        let other = Lock::new();
        let mut grant = lock.enter().unwrap();
        thread::scope(|scope| {
            scope.spawn(|| {
                let _held = lock.enter().unwrap();
                set.notifyOne();
            });
            assert!(set.wait(&mut grant).unwrap());
        });
        assert!(lock.enter().is_err());
        let mut foreign = other.enter().unwrap();
        assert!(!set.wait(&mut foreign).unwrap());
        assert!(other.enter().is_err());
    }
}
