#![forbid(unsafe_code)]

use crate::Failure;
use std::cell::RefCell;
use std::sync::{Arc, Mutex};
use std::thread::{self, Scope, ScopedJoinHandle};

type Outcome = Result<(), Failure>;

trait Work: Send {
    fn call(&self) -> Outcome;
    fn end(self: Box<Self>) -> Outcome;
}

struct Bound<E, I, R> {
    environment: E,
    invoke: I,
    release: R,
}

impl<E, I, R> Work for Bound<E, I, R>
where
    E: Send,
    I: Fn(&E) -> Outcome + Send,
    R: FnOnce(E) -> Outcome + Send,
{
    fn call(&self) -> Outcome { (self.invoke)(&self.environment) }

    fn end(self: Box<Self>) -> Outcome {
        let Self { environment, release, .. } = *self;
        release(environment)
    }
}

pub struct Job<'env>(Box<dyn Work + 'env>);

impl<'env> Job<'env> {
    pub fn new<E: Send + 'env>(
        environment: E,
        invoke: impl Fn(&E) -> Outcome + Send + 'env,
        release: impl FnOnce(E) -> Outcome + Send + 'env,
    ) -> Self {
        Self(Box::new(Bound { environment, invoke, release }))
    }

    pub fn exclusive<E: Send + 'env>(
        environment: E,
        invoke: fn(&mut E) -> Outcome,
        release: fn(E) -> Outcome,
    ) -> Self {
        Self::new(
            RefCell::new(environment),
            move |cell| invoke(&mut *cell.borrow_mut()),
            move |cell| release(cell.into_inner()),
        )
    }

    pub fn call(&self) -> Outcome { self.0.call() }

    fn run(self) -> Outcome {
        let result = self.call();
        crate::TryRelease::try_release(self)?;
        result
    }

    fn refuse(self, failure: Failure) -> Outcome {
        crate::TryRelease::try_release(self)?;
        Err(failure)
    }
}

impl crate::TryRelease for Job<'_> {
    fn try_release(self) -> Outcome { self.0.end() }
}

impl crate::Release for Job<'_> {
    fn release(self) { crate::TryRelease::try_release(self).expect("infallible job end"); }
}

pub struct Group<'scope, 'env> {
    scope: &'scope Scope<'scope, 'env>,
    handles: RefCell<Vec<ScopedJoinHandle<'scope, Outcome>>>,
}

impl<'scope, 'env> Group<'scope, 'env> {
    pub fn spawn(&self, job: Job<'scope>) -> Result<(), Failure> {
        let reserved = self.handles.borrow_mut().try_reserve(1);
        if let Err(error) = reserved {
            return job.refuse(Failure::new(error.to_string().into(), "Group.spawn"));
        }
        // Builder consumes its closure even if the OS refuses the thread.
        // Retain the job until the worker takes it or the caller must end it.
        let pending = Arc::new(Mutex::new(Some(job)));
        let worker = Arc::clone(&pending);
        let launched = thread::Builder::new().spawn_scoped(self.scope, move || {
            let work = worker.lock().unwrap().take().expect("unclaimed job");
            work.run()
        });
        match launched {
            Ok(handle) => {
                self.handles.borrow_mut().push(handle);
                Ok(())
            }
            Err(error) => {
                let work = pending.lock().unwrap().take().expect("unstarted job");
                work.refuse(Failure::new(error.to_string().into(), "Group.spawn"))
            }
        }
    }
}

pub fn scope<'env>(body: impl for<'scope> FnOnce(&Group<'scope, 'env>) -> Result<(), Failure>) -> Result<(), Failure> {
    thread::scope(|scope| {
        let group = Group { scope, handles: RefCell::new(Vec::new()) };
        let mut result = body(&group);
        let mut failed = false;
        for handle in group.handles.into_inner() {
            let joined = handle.join().unwrap_or_else(|panic| std::panic::resume_unwind(panic));
            if !failed && joined.is_err() {
                result = joined;
                failed = true;
            }
        }
        result
    })
}
