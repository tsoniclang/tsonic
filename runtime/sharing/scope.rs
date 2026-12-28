#![forbid(unsafe_code)]

use crate::Failure;
use std::cell::RefCell;
use std::sync::{Arc, Mutex};
use std::thread::{self, Scope, ScopedJoinHandle};

type Outcome = Result<(), Failure>;

pub struct Job<'env>(Box<dyn FnOnce(bool) -> Outcome + Send + 'env>);

impl<'env> Job<'env> {
    pub fn new<E: Send + 'env>(environment: E, invoke: fn(E) -> Outcome, release: fn(E) -> Outcome) -> Self {
        Self(Box::new(move |start| {
            if start { invoke(environment) } else { release(environment) }
        }))
    }

    fn refuse(self, failure: Failure) -> Outcome {
        crate::TryRelease::try_release(self)?;
        Err(failure)
    }
}

impl crate::TryRelease for Job<'_> {
    fn try_release(self) -> Outcome { (self.0)(false) }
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
            (work.0)(true)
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
