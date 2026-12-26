use std::cell::RefCell;
use tsonic_runtime::{Failure, Text};

type Saved = Box<dyn FnOnce() -> Result<i32, Failure>>;
thread_local! {
    static NOTES: RefCell<Vec<i32>> = const { RefCell::new(Vec::new()) };
    static SAVED: RefCell<Option<Saved>> = const { RefCell::new(None) };
}

// The test client owns the event log across calls. Reserve it alongside
// lazy statics before measuring, and retain that allocation on drain.
pub fn prepare() { NOTES.with_borrow_mut(|items| items.reserve(256)); }
pub fn record(value: i32) { NOTES.with_borrow_mut(|items| items.push(value)); }
pub fn notes() -> Vec<i32> { NOTES.with_borrow_mut(|items| items.drain(..).collect()) }
pub fn drain() -> i32 { notes().into_iter().fold(0, i32::wrapping_add) }
pub fn fail_close() -> Result<(), Failure> {
    record(1);
    Err(Failure::new(Text::literal("close"), "boundary.ts"))
}

pub fn magnitude(value: i32) -> i32 { value.abs() }
pub fn truth(value: bool) -> bool { value }
pub fn apply(f: impl FnOnce() -> Result<i32, Failure>) -> Result<i32, Failure> { f() }
pub fn keep(f: impl FnOnce() -> Result<i32, Failure> + 'static) {
    drop(SAVED.replace(Some(Box::new(f))));
}
pub fn call_kept() -> Result<i32, Failure> { SAVED.take().expect("no saved callback")() }

#[derive(Clone)]
pub struct B(std::rc::Rc<i32>);
pub fn make(value: i32) -> B { B(std::rc::Rc::new(value)) }
pub fn value(handle: &B) -> i32 { *handle.0 }
