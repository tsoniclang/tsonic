#![forbid(unsafe_code)]

use crate::Failure;
use std::cell::RefCell;
use std::sync::{Arc, Mutex};
use std::thread::{self, Scope, ScopedJoinHandle};

type Outcome = Result<(), Failure>;

// The group transfers each job to exactly one of the worker or the refusal path.
pub struct Job<'env>(Box<dyn FnOnce(bool) -> Outcome + Send + 'env>);

impl<'env> Job<'env> {
    pub fn new<E: Send + 'env>(
        environment: E,
        invoke: impl FnOnce(&E) -> Outcome + Send + 'env,
        release: impl FnOnce(E) -> Outcome + Send + 'env,
    ) -> Self {
        Self::exclusive(environment, move |value| invoke(value), release)
    }

    pub fn exclusive<E: Send + 'env>(
        mut environment: E,
        invoke: impl FnOnce(&mut E) -> Outcome + Send + 'env,
        release: impl FnOnce(E) -> Outcome + Send + 'env,
    ) -> Self {
        Self(Box::new(move |accepted| {
            let result = if accepted { invoke(&mut environment) } else { Ok(()) };
            release(environment)?;
            result
        }))
    }

    // The worker entry owns both invocation and release, including on failure.
    pub fn consuming<E: Send + 'env>(
        environment: E,
        worker: impl FnOnce(E) -> Outcome + Send + 'env,
        refuse: impl FnOnce(E) -> Outcome + Send + 'env,
    ) -> Self {
        Self(Box::new(move |accepted| {
            if accepted { worker(environment) } else { refuse(environment) }
        }))
    }

    fn run(self) -> Outcome { (self.0)(true) }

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

/// A group cannot be used for a submission after the join.
///
/// ```compile_fail,E0521
/// use tsonic_runtime::scope::{scope, Job};
/// let mut closed = None;
/// scope(|group| { closed = Some(group); Ok(()) }).unwrap();
/// closed.unwrap().spawn(Job::new((), |_| Ok(()), |_| Ok(()))).unwrap();
/// ```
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};

    struct Capture<'a>(&'a AtomicUsize);

    fn end(value: Capture<'_>) -> Outcome {
        assert_eq!(value.0.fetch_add(1, SeqCst), 0);
        Ok(())
    }

    #[test]
    fn one_end_on_success_failure_and_refusal() {
        for consuming in [false, true] {
            for (accepted, fails) in [(true, false), (true, true), (false, false)] {
                let calls = AtomicUsize::new(0);
                let ends = AtomicUsize::new(0);
                let invoke = |_: &Capture<'_>| {
                    calls.fetch_add(1, SeqCst);
                    if fails { Err(Failure::new("failed".into(), "invoke")) } else { Ok(()) }
                };
                let result = scope(|group| {
                    let captured = Capture(&ends);
                    let job = if consuming {
                        Job::consuming(captured, |item| {
                            let outcome = invoke(&item);
                            end(item)?;
                            outcome
                        }, end)
                    } else {
                        Job::new(captured, invoke, end)
                    };
                    if accepted { group.spawn(job) } else { job.refuse(Failure::new("closed".into(), "Group.spawn")) }
                });
                assert_eq!(result.is_err(), !accepted || fails);
                assert_eq!(calls.load(SeqCst), usize::from(accepted));
                assert_eq!(ends.load(SeqCst), 1);
            }
        }
    }
}
