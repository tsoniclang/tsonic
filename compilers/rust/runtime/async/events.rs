#![forbid(unsafe_code)]

// Hooks belong to the program entry. A library host running its own loop
// receives failures directly and never inherits another thread's hooks.
use crate::{Failure, Text};
use std::cell::{Cell, RefCell};
use std::rc::Rc;

type Uncaught = Rc<dyn Fn(&Failure, bool) -> Result<bool, Failure>>;
type Ending = Rc<dyn Fn(bool, i32) -> Result<(), Failure>>;

#[derive(Default)]
struct Hooks {
    uncaught: Option<Uncaught>,
    ending: Option<Ending>,
}

thread_local! {
    static MAIN: RefCell<Option<Hooks>> = const { RefCell::new(None) };
    static STATUS: Cell<Option<i32>> = const { Cell::new(None) };
    static EXITING: Cell<bool> = const { Cell::new(false) };
}

pub fn status() -> Option<i32> { STATUS.get() }
pub fn set_status(code: Option<i32>) { STATUS.set(code); }

fn missing() -> Failure {
    Failure::new(Text::literal("Expected the program loop"), "events")
}

fn duplicate() -> Failure {
    Failure::new(Text::literal("Program hook already registered"), "events")
}

pub fn on_uncaught(
    callback: impl Fn(&Failure, bool) -> Result<bool, Failure> + 'static,
) -> Result<(), Failure> {
    let hook: Uncaught = Rc::new(callback);
    MAIN.with_borrow_mut(|current| {
        let hooks = current.as_mut().ok_or_else(missing)?;
        if hooks.uncaught.is_some() { return Err(duplicate()); }
        hooks.uncaught = Some(hook.clone());
        Ok(())
    })
}

pub fn on_ending(
    callback: impl Fn(bool, i32) -> Result<(), Failure> + 'static,
) -> Result<(), Failure> {
    let hook: Ending = Rc::new(callback);
    MAIN.with_borrow_mut(|current| {
        let hooks = current.as_mut().ok_or_else(missing)?;
        if hooks.ending.is_some() { return Err(duplicate()); }
        hooks.ending = Some(hook.clone());
        Ok(())
    })
}

pub(crate) fn offer(result: Result<(), Failure>, task: bool) -> Result<(), Failure> {
    let Err(mut error) = result else { return Ok(()) };
    if error.offered { return Err(error); }
    let hook = MAIN.with_borrow(|main| main.as_ref()?.uncaught.clone());
    let Some(hook) = hook else { return Err(error) };
    error.offered = true;
    match crate::native(|| hook(&error, task)) {
        Ok(true) => Ok(()),
        Ok(false) => Err(error),
        Err(mut failure) => {
            failure.offered = true;
            Err(failure)
        }
    }
}

fn ending(before: bool, code: i32) -> Result<(), Failure> {
    let hook = MAIN.with_borrow(|main| main.as_ref()?.ending.clone());
    let Some(hook) = hook else { return Ok(()) };
    if !before && EXITING.replace(true) { return Ok(()); }
    crate::native(|| hook(before, code))
}

pub(crate) fn before() -> Result<(), Failure> {
    ending(true, status().unwrap_or(0))
}

pub(crate) fn exit(failed: bool) -> Result<(), Failure> {
    let code = status().unwrap_or(if failed { 1 } else { 0 });
    let result = ending(false, code);
    let saved = status();
    // Release captures with the loop still installed, outside the borrow.
    let ending = MAIN.with_borrow_mut(|hooks| hooks.as_mut()?.ending.take());
    drop(ending);
    set_status(saved);
    EXITING.set(false);
    result
}

/// A task rejected by a library with no remaining receiver.
pub fn unhandled(error: Failure) { crate::start::report(error, true); }

pub fn exit_now(code: i32) -> ! {
    set_status(Some(code));
    if let Err(error) = ending(false, code) {
        eprintln!("{error}");
        std::process::exit(1);
    }
    std::process::exit(status().unwrap_or(code))
}

pub(crate) fn program(entry: impl Future<Output = Result<(), Failure>>) -> Result<(), Failure> {
    crate::turns::program(entry)
}

pub(crate) fn uninstall() { drop(MAIN.take()); }

pub(crate) fn install() {
    MAIN.set(Some(Hooks::default()));
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{task, wait};
    use std::time::Duration;

    #[test]
    #[cfg_attr(miri, ignore = "starts a subprocess with the current executable")]
    fn immediate_exit_runs_once_even_when_the_hook_exits() {
        const CHILD: &str = "TSONIC_TEST_IMMEDIATE_EXIT";
        if let Ok(mode) = std::env::var(CHILD) {
            program(async move {
                on_ending(move |before, status| {
                    assert!(!before);
                    assert_eq!(status, 7);
                    eprintln!("exit hook");
                    if mode == "nested" { exit_now(9); }
                    Err(Failure::new(crate::Text::literal("listener failed"), "exit"))
                })?;
                exit_now(7)
            }).unwrap();
            panic!("immediate exit returned");
        }
        for (mode, expected) in [("nested", 9), ("failure", 1)] {
            let output = std::process::Command::new(std::env::current_exe().unwrap())
                .args(["--exact", "events::tests::immediate_exit_runs_once_even_when_the_hook_exits", "--nocapture"])
                .env(CHILD, mode).output().unwrap();
            let text = String::from_utf8_lossy(&output.stderr);
            assert_eq!(output.status.code(), Some(expected), "{text}");
            assert_eq!(text.matches("exit hook").count(), 1);
            assert_eq!(text.contains("listener failed"), mode == "failure");
        }
    }

    #[test]
    fn only_unhandled_failures_close_the_other_task() {
        use crate::task::Delivery::*;
        use std::{future::poll_fn, process::ExitCode, task::Poll};
        for from_main in [false, true] {
            for accepted in [false, true] {
                let saved = Rc::new(Cell::new(None));
                let outcome = saved.clone();
                let offers = Rc::new(Cell::new(0));
                let calls = offers.clone();
                let code = crate::start::run(|| {
                    if accepted {
                        on_uncaught(move |failure, task| {
                            assert_eq!(failure.place(), "events");
                            assert_eq!(task, !from_main);
                            calls.set(calls.get() + 1);
                            Ok(true)
                        })?;
                    }
                    if !from_main {
                        let mut first = true;
                        let fail_later = poll_fn(move |cx| {
                            if std::mem::take(&mut first) {
                                cx.waker().wake_by_ref();
                                return Poll::Pending;
                            }
                            Poll::Ready(Failed(missing()))
                        });
                        task::begin(fail_later, |_: ()| Ok(()), "call")?.background("detach")?;
                    }
                    let mut first = true;
                    let save_later = poll_fn(move |cx| {
                        if std::mem::take(&mut first) {
                            cx.waker().wake_by_ref();
                            return Poll::Pending;
                        }
                        let closed = task::closing(cx);
                        assert_eq!(outcome.replace(Some(!closed)), None);
                        Poll::Ready(if closed { Closed(Ok(())) } else { Delivered(()) })
                    });
                    task::begin(save_later, |_| Ok(()), "call")?.background("detach")?;
                    if from_main { Err(missing()) } else { Ok(()) }
                });
                assert_eq!(offers.get(), i32::from(accepted));
                assert_eq!(saved.get(), Some(accepted));
                assert_eq!(code, if accepted { ExitCode::SUCCESS } else { ExitCode::FAILURE });
            }
        }
    }

    #[test]
    fn listener_receives_failure_of_late_result_end_once() {
        let seen = Rc::new(Cell::new(0));
        let events = seen.clone();
        program(async {
            on_uncaught(move |e, background| {
                assert!(background);
                assert_eq!(e.place(), "end");
                events.set(events.get() + 1);
                Ok(true)
            })?;
            wait::at_end(|| {
                task::begin(async { task::Delivery::Delivered(12) },
                    |n| { assert_eq!(n, 12); Err(crate::fault::bounds("end")) }, "call")?
                    .background("background")
            })
        }).unwrap();
        assert_eq!(seen.get(), 1);
    }

    #[test]
    #[cfg_attr(miri, ignore = "starts a subprocess with the current executable")]
    fn unhandled_background_error_sets_status_and_prints_its_own_line() {
        const CHILD: &str = "TSONIC_BACKGROUND_CHILD";
        if std::env::var_os(CHILD).is_some() {
            let status = crate::start::run(|| {
                task::begin(async { task::Delivery::Failed(missing()) }, |_: ()| Ok(()), "call")?
                    .background("detach")
            });
            std::process::exit(if status == std::process::ExitCode::FAILURE { 1 } else { 0 })
        }
        let out = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "events::tests::unhandled_background_error_sets_status_and_prints_its_own_line",
                "--nocapture"]).env(CHILD, "1").output().unwrap();
        assert_eq!(out.status.code(), Some(1));
        assert_eq!(String::from_utf8(out.stderr).unwrap().lines()
            .filter(|s| *s == "Error: Expected the program loop").count(), 1);
    }

    #[test]
    fn no_hooks_for_library_hosts() {
        wait::finish(async {
            assert!(on_ending(|_, _| Ok(())).is_err());
            assert!(on_uncaught(|_, _| Ok(true)).is_err());
            Ok(())
        }).unwrap();
    }

    #[test]
    fn handled_entry_and_task_failures_allow_normal_exit() {
        let log = Rc::new(RefCell::new(Vec::new()));
        let errors = log.clone();
        let ends = log.clone();
        program(async {
            on_uncaught(move |failure, background| {
                errors.borrow_mut().push((failure.place().to_owned(), background as i32));
                Ok(true)
            })?;
            assert!(on_uncaught(|_, _| Ok(false)).is_err());
            on_ending(move |before, code| {
                ends.borrow_mut().push((if before { "before" } else { "exit" }.to_owned(), code));
                Ok(())
            })?;
            set_status(Some(12));
            task::begin(async { task::Delivery::Failed(missing()) }, |_: ()| Ok(()), "call")?.background("detach")?;
            Err(duplicate())
        }).unwrap();
        let expected = [("events", 0), ("events", 1), ("before", 12), ("exit", 12)];
        assert_eq!(*log.borrow(), expected.map(|(s, code)| (s.to_owned(), code)));
        set_status(None);
    }

    #[test]
    fn a_declined_error_skips_before_exit() {
        let error = program(async {
            on_uncaught(|failure, task| {
                assert!(!task);
                assert!(failure.offered);
                Ok(false)
            })?;
            on_ending(|before, code| {
                assert!(!before);
                assert_eq!(code, 1);
                Ok(())
            })?;
            wait::timer(Duration::ZERO, || Err(missing()))?;
            wait::sleep(Duration::ZERO)?.await
        }).unwrap_err();
        assert!(error.offered);
        assert!(on_ending(|_, _| Ok(())).is_err());
    }

    #[test]
    fn before_exit_is_final_even_when_it_starts_background_work() {
        let count = Rc::new(Cell::new(0));
        let calls = count.clone();
        program(async {
            on_ending(move |before, _| {
                if before {
                    calls.set(calls.get() + 1);
                    if calls.get() == 1 {
                        task::begin(async { wait::sleep(Duration::ZERO).unwrap().await.into() }, |_| Ok(()), "start")?
                            .background("detach")?;
                    }
                }
                Ok(())
            })
        }).unwrap();
        assert_eq!(count.get(), 1);
    }

    #[test]
    fn independent_failures_and_exit_before_cleanup() {
        let history = Rc::new(RefCell::new(Vec::new()));
        let failures = history.clone();
        let endings = history.clone();
        let cleanup = history.clone();
        program(async {
            on_uncaught(move |_, task| {
                failures.borrow_mut().push(if task { "rejection" } else { "uncaught" });
                Ok(true)
            })?;
            on_ending(move |before, _| {
                endings.borrow_mut().push(if before { "before" } else { "exit" });
                Ok(())
            })?;
            wait::at_end(move || { cleanup.borrow_mut().push("end"); Ok(()) })?;
            unhandled(missing());
            crate::start::unhandled(duplicate());
            Ok(())
        }).unwrap();
        assert_eq!(*history.borrow(), ["rejection", "uncaught", "before", "exit", "end"]);
    }

    #[test]
    fn explicit_status_reaches_exit_and_cleanup_failure_wins() {
        let failure = program(async {
            set_status(Some(17));
            on_ending(|before, code| {
                assert!(!before);
                assert_eq!(code, 17);
                set_status(Some(19));
                Err(duplicate())
            })?;
            wait::at_end(|| {
                set_status(Some(20));
                Err(Failure::new(Text::literal("cleanup"), "end"))
            })?;
            Err(missing())
        }).unwrap_err();
        assert_eq!(failure.place(), "end");
        assert_eq!(status(), Some(19));
        set_status(None);
    }

    #[test]
    fn worker_loop_has_no_program_hooks() {
        program(async {
            on_uncaught(|_, _| panic!("worker event in parent"))?;
            std::thread::spawn(|| {
                let result = wait::finish(async {
                    wait::sleep(Duration::ZERO)?.await?;
                    Err::<(), _>(missing())
                });
                assert_eq!(result.unwrap_err().place(), "events");
            }).join().unwrap();
            Ok(())
        }).unwrap();
    }
}
