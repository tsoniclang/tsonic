use std::collections::VecDeque;
use std::sync::{Condvar, Mutex};
use std::thread::{self, JoinHandle, ThreadId};
use tsonic_runtime::Failure;

pub use tsonic_runtime::scope::{Group, scope};

pub struct Handle(JoinHandle<Result<(), Failure>>);

impl Handle {
    pub fn join(self) -> Result<(), Failure> {
        self.0.join().unwrap_or_else(|panic| std::panic::resume_unwind(panic))
    }
}

pub fn start(job: impl FnOnce() -> Result<(), Failure> + Send + 'static) -> Result<Handle, Failure> {
    thread::Builder::new().spawn(move || {
        let mut result = tsonic_runtime::native(job);
        tsonic_runtime::remember(&mut result, crate::r#loop::endthread());
        result
    }).map(Handle).map_err(|error| Failure::from_io(error, "start"))
}

// The worker pool moves here from runtime/async/pool.rs at the library cut.
// Completion belongs to the submitted job. It carries no local executor.
type Job = Box<dyn FnOnce() + Send>;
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
        tsonic_runtime::native(job);
    }
}

pub fn submit(job: Job) -> Result<(), Failure> {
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
    pool.jobs.push_back(job);
    drop(pool);
    READY.notify_one();
    Ok(())
}

#[derive(Default)]
pub struct Lock {
    holder: Mutex<Option<ThreadId>>,
    free: Condvar,
}

impl Lock {
    pub fn new() -> Self { Self::default() }

    pub fn enter(&self) -> bool {
        let current = thread::current().id();
        let guard = self.holder.lock().unwrap();
        if *guard == Some(current) { return false; }
        let mut guard = self.free.wait_while(guard, |owner| owner.is_some()).unwrap();
        *guard = Some(current);
        true
    }

    pub fn leave(&self) {
        let mut guard = self.holder.lock().unwrap();
        assert_eq!(*guard, Some(thread::current().id()));
        *guard = None;
        self.free.notify_one();
    }
}

#[derive(Default)]
pub struct WaitSet {
    ready: Condvar,
    admission: Mutex<()>,
}

impl WaitSet {
    pub fn new() -> Self { Self::default() }

    pub fn wait(&self, lock: &Lock) {
        // No notification can pass between releasing the lock and enrollment.
        let admission = self.admission.lock().unwrap();
        lock.leave();
        drop(self.ready.wait(admission).unwrap());
        assert!(lock.enter());
    }

    pub fn notify_one(&self) {
        let _admission = self.admission.lock().unwrap();
        self.ready.notify_one();
    }

    pub fn notify_all(&self) {
        let _admission = self.admission.lock().unwrap();
        self.ready.notify_all();
    }
}
