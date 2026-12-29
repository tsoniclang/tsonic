#![forbid(unsafe_code)]

// The pool never holds a pointer to a local task. Each job owns the sender
// of a single result, and each loop has its own wake tokens.
use crate::{Failure, Text, turns::Loop};
use std::collections::VecDeque;
use std::future::poll_fn;
use std::sync::{Arc, Condvar, Mutex};
use std::task::{Poll, Waker};
use std::thread;

type Job = Box<dyn FnOnce() + Send>;

struct Pool {
    workers: usize,
    idle: usize,
    jobs: VecDeque<Job>,
    #[cfg(test)]
    handles: Vec<thread::JoinHandle<()>>,
}

static POOL: Mutex<Pool> = Mutex::new(Pool {
    workers: 0, idle: 0, jobs: VecDeque::new(),
    #[cfg(test)]
    handles: Vec::new(),
});
static READY: Condvar = Condvar::new();

fn worker() {
    loop {
        let mut pool = POOL.lock().unwrap();
        while pool.jobs.is_empty() {
            #[cfg(test)]
            if pool.workers == 0 { return; }
            pool.idle += 1;
            pool = READY.wait(pool).unwrap();
            pool.idle -= 1;
        }
        let job = pool.jobs.pop_front().unwrap();
        drop(pool);
        crate::native(job);
    }
}

pub fn submit(job: Job) -> Result<(), Failure> {
    let mut pool = POOL.lock().unwrap();
    if pool.jobs.len() >= pool.idle && pool.workers < 4 {
        match thread::Builder::new().spawn(worker) {
            Ok(_handle) => {
                pool.workers += 1;
                #[cfg(test)]
                pool.handles.push(_handle);
            }
            Err(error) if pool.workers == 0 => {
                drop(pool);
                return Err(crate::fault::from_native(error, "work"));
            }
            Err(_) => {} // Existing workers can serve the queue.
        }
    }
    pool.jobs.push_back(job);
    drop(pool);
    READY.notify_one();
    Ok(())
}

enum State<T> {
    Waiting(Option<Waker>),
    Ready(Option<T>),
    Closed,
}

type Slot<T> = Arc<Mutex<State<T>>>;

pub struct Sender<T>(Option<Slot<T>>);
struct Receiver<T>(Slot<T>);

fn pair<T>() -> (Sender<T>, Receiver<T>) {
    let slot = Arc::new(Mutex::new(State::Waiting(None)));
    (Sender(Some(slot.clone())), Receiver(slot))
}

impl<T> Sender<T> {
    pub fn send(mut self, value: T) {
        self.complete(Some(value));
    }

    fn complete(&mut self, value: Option<T>) {
        let Some(slot) = self.0.take() else { return };
        let mut state = slot.lock().unwrap();
        let State::Waiting(waiter) = &mut *state else { return };
        let wake = waiter.take();
        *state = State::Ready(value);
        drop(state);
        if let Some(waker) = wake { waker.wake(); }
    }
}

impl<T> Drop for Sender<T> {
    fn drop(&mut self) { self.complete(None); }
}

impl<T> Receiver<T> {
    async fn receive(self) -> Option<T> {
        poll_fn(|cx| {
            let waker = cx.waker().clone();
            let mut state = self.0.lock().unwrap();
            match &mut *state {
                State::Waiting(waiter) => {
                    let old = waiter.replace(waker);
                    drop(state);
                    drop(old);
                    Poll::Pending
                }
                State::Ready(value) => Poll::Ready(value.take()),
                State::Closed => unreachable!(),
            }
        }).await
    }
}

impl<T> Drop for Receiver<T> {
    fn drop(&mut self) {
        let previous = std::mem::replace(&mut *self.0.lock().unwrap(), State::Closed);
        drop(previous);
    }
}

pub fn answer<T: Send>() -> Result<(Sender<T>, impl Future<Output = Result<T, Failure>>), Failure> {
    Loop::current("answer")?;
    let (sender, receiver) = pair();
    Ok((sender, async move {
        receiver.receive().await.ok_or_else(|| Failure::new(
            Text::literal("The operation ended without a result"), "answer",
        ))
    }))
}

pub fn work<T: Send + 'static>(
    action: impl FnOnce() -> T + Send + 'static,
) -> Result<impl Future<Output = T>, Failure> {
    Loop::current("work")?;
    let (sender, receiver) = pair();
    submit(Box::new(move || sender.send(action())))?;
    Ok(async move {
        // The pool owns the job until execution. A native panic aborts.
        receiver.receive().await.expect("worker returned without sending")
    })
}

// Production workers live for the process. Serialize only tests starting
// the pool, then join all workers so Miri can check the final allocations.
#[cfg(test)]
pub(crate) fn test_workers() -> impl Drop {
    static USERS: Mutex<()> = Mutex::new(());
    struct Group { _exclusive: std::sync::MutexGuard<'static, ()> }
    impl Drop for Group {
        fn drop(&mut self) {
            let handles = {
                let mut pool = POOL.lock().unwrap();
                pool.workers = 0;
                READY.notify_all();
                std::mem::take(&mut pool.handles)
            };
            for handle in handles { handle.join().unwrap(); }
        }
    }
    Group { _exclusive: USERS.lock().unwrap() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wait::finish;
    use std::sync::mpsc;

    #[test]
    fn no_registration_without_loop() {
        assert!(work(|| 1).is_err());
        assert!(answer::<i32>().is_err());
    }

    #[test]
    fn answer_before_first_poll_and_abandoned_sender() {
        finish(async {
            let (sender, result) = answer()?;
            sender.send(37);
            assert_eq!(result.await?, 37);
            let (sender, result) = answer::<i32>()?;
            drop(sender);
            assert_eq!(result.await.unwrap_err().place(), "answer");
            Ok(())
        }).unwrap();
    }

    #[test]
    fn two_hundred_worker_answers_keep_their_own_receivers() {
        let _group = test_workers();
        finish(async {
            let mut answers = Vec::new();
            for id in 0..200 { answers.push(work(move || id)?); }
            for (id, answer) in answers.into_iter().enumerate().rev() {
                assert_eq!(answer.await, id);
            }
            Ok(())
        }).unwrap();
    }

    #[test]
    fn worker_wakes_original_thread_and_preserves_nested_result() {
        let _group = test_workers();
        let owner = thread::current().id();
        finish(async {
            let job = work(|| Err::<(), _>(thread::current().id())).map_err(std::io::Error::other);
            assert_ne!(job.unwrap().await.unwrap_err(), owner);
            assert_eq!(thread::current().id(), owner);
            Ok(())
        }).unwrap();
    }

    struct Where(mpsc::Sender<thread::ThreadId>);
    impl Drop for Where {
        fn drop(&mut self) { self.0.send(thread::current().id()).unwrap(); }
    }

    #[test]
    fn cancellation_releases_on_the_side_that_still_owns_the_value() {
        finish(async {
            let (tx, rx) = mpsc::channel();
            let (sender, result) = answer()?;
            sender.send(Where(tx.clone()));
            drop(result);
            assert_eq!(rx.recv().unwrap(), thread::current().id());
            let (sender, result) = answer()?;
            drop(result);
            let worker = thread::spawn(move || sender.send(Where(tx)));
            worker.join().unwrap();
            assert_ne!(rx.recv().unwrap(), thread::current().id());
            Ok(())
        }).unwrap();
    }
}
