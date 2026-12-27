use std::{cell::RefCell, pin::Pin, task::{Context, Poll}};
use tsonic_runtime::{sequence::{Advance, Sequence}, wait};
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
impl PartialEq for B {
    fn eq(&self, other: &Self) -> bool { std::rc::Rc::ptr_eq(&self.0, &other.0) }
}
pub struct Turn(Option<wait::Sleep>);
pub fn later() -> Turn { Turn(None) }

impl Future for Turn {
    type Output = Result<(), Failure>;
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.0.is_none() { self.0 = Some(wait::sleep(std::time::Duration::ZERO)?); }
        Pin::new(self.0.as_mut().unwrap()).poll(cx)
    }
}

pub fn close_later(mut turn: Pin<&mut Turn>) -> Result<(), Failure> {
    // Sleep cancels the timer and withdraws its waker when dropped.
    drop(turn.0.take());
    Ok(())
}

pub fn started(items: Sequence<i32>) -> Sequence<i32> {
    let Advance::Item(rest, _) = items.next() else { panic!("Expected a yield before release") };
    rest
}
pub fn close_started(items: Sequence<i32>) -> Result<(), Failure> { items.close() }

pub fn make(value: i32) -> B { B(std::rc::Rc::new(value)) }
pub fn value(handle: &B) -> i32 { *handle.0 }

pub fn same<T>(value: T) -> T { value }
pub fn first<T: ?Sized>(n: i32, _: &T) -> i32 { n }
pub fn size(path: &Text) -> i32 { path.as_str().chars().count() as i32 }
pub fn join(paths: &[Text]) -> Text {
    Text::from(paths.iter().map(Text::as_str).collect::<Vec<_>>().join("/").as_str())
}
pub fn mode(name: &Text) -> i32 {
    match name.as_str() { "r" => 1, "w" => 2, _ => panic!("unknown mode") }
}
pub fn stop() -> Result<core::convert::Infallible, Failure> {
    Err(Failure::new(Text::literal("stop"), "boundary.ts"))
}

#[derive(Clone)]
pub struct Stats(std::sync::Arc<Text>);
pub fn stats(path: &Text) -> Stats { Stats(std::sync::Arc::new(path.clone())) }
pub fn stats_size(file: &Stats) -> f64 { f64::from(size(&file.0)) }
pub fn stats_time(_: &Stats, zone: &Text) -> f64 { f64::from(size(zone)) }

#[derive(Clone)]
pub struct Point { pub x: i32, pub y: Option<Text> }
pub fn point(x: i32) -> Point { Point { x, y: None } }

#[derive(Clone, Copy)]
pub struct Port(i64);
pub fn port() -> Port { Port(0) }
pub fn at(address: i64) -> Port { Port(address) }
pub fn raw(port: &Port, offset: i32) -> i64 { port.0.wrapping_add(i64::from(offset)) }

#[derive(Clone, Copy)]
pub struct Left(i32);
#[derive(Clone, Copy)]
pub struct Right(i32);
pub fn left() -> Left { Left(2) }
pub fn right() -> Right { Right(3) }
pub fn add(left: &Left, right: &Right) -> i32 { left.0 + right.0 }

#[derive(Clone)]
pub struct Cell(i32);
pub fn cell(value: i32) -> Cell { Cell(value) }
pub fn blank() -> Cell { Cell(0) }
pub fn get<T: From<i32>>(cell: &Cell) -> T { T::from(cell.0) }
pub fn echo<T>(_: &Cell, value: T) -> T { value }

pub struct Deque<T>(Vec<T>);
pub fn deque<T>() -> Deque<T> { Deque(Vec::new()) }
pub fn push<T>(items: &mut Deque<T>, value: T) { items.0.push(value); }
pub fn pop<T>(items: &mut Deque<T>) -> Option<T> { items.0.pop() }
pub fn count<T>(items: &Deque<T>) -> u32 { tsonic_runtime::list::count(items.0.len()) }

pub struct Conn;
pub fn open() -> Conn { Conn }
pub fn go(_: &Conn) { record(1); }
pub fn close(_: Conn) { record(10); }

impl PartialEq for Stats {
    fn eq(&self, other: &Self) -> bool { std::sync::Arc::ptr_eq(&self.0, &other.0) }
}

pub struct It<T>(Text, std::marker::PhantomData<T>);
pub fn iterator<T>() -> It<T> { It(Text::literal("empty"), std::marker::PhantomData) }
pub fn next<T>(_: &mut It<T>) -> Result<Option<T>, Failure> { Ok(None) }
pub fn name<T>(it: &It<T>) -> &Text { &it.0 }

use tsonic_runtime::Unknown;
thread_local! {
    static VALUES: RefCell<Vec<(Text, Unknown)>> = const { RefCell::new(Vec::new()) };
}
pub fn write_unknown(key: &Text, value: &Unknown) {
    VALUES.with_borrow_mut(|items| {
        items.retain(|(k, _)| k != key);
        items.push((key.clone(), value.clone()));
    });
}
pub fn read_unknown(key: &Text) -> Unknown {
    VALUES.with_borrow(|items| items.iter().find(|(k, _)| k == key)
        .map_or_else(Unknown::absent, |(_, v)| v.clone()))
}
pub fn finish() { drop(VALUES.take()); }

use tsonic_runtime::{TryRelease, function::{Code, Function, free, nothing}};
type Action = Function<unsafe fn(*mut ()) -> Result<(), Failure>>;
type Forward = Function<unsafe fn(*mut (), Action) -> Result<(), Failure>>;
type Consumer = Function<unsafe fn(*mut (), i32, Action) -> Result<(), Failure>>;
// The fixture supplies an internal Code table directly. Its result can
// carry a loan of the action, so the call slot receives the original pointer.
type Nested = Function<unsafe fn(*mut (), *const Action) -> Result<Forward, Failure>>;
type Later = Function<unsafe fn(*mut ()) -> Result<Text, Failure>>;

pub fn invoke<T>(f: impl FnOnce() -> Result<i32, Failure>) -> Result<i32, Failure> { f() }
pub fn map(items: &[Text], f: impl Fn(&Text) -> Result<Text, Failure>) -> Result<Vec<Text>, Failure> {
    items.iter().map(f).collect()
}
// Use the table and address from the same live handle synchronously.
// The plain callbacks below ignore their null environment and consume
// owned inputs exactly once. Borrowed inputs never escape.
fn run(action: &Action) -> Result<(), Failure> {
    unsafe { (action.call())(action.environment()) }
}
pub fn twice(action: &mut Action) {
    run(action).expect("first callback");
    run(action).expect("second callback");
}
pub fn each(mut actions: Vec<Action>) {
    let mut result = actions.iter().try_for_each(run);
    while let Some(action) = actions.pop() { result = result.and(action.try_release()); }
    result.expect("each callback");
}
fn consume(_: *mut (), action: Action) -> Result<(), Failure> {
    run(&action).and(action.try_release())
}
pub fn forward() -> Forward {
    unsafe { Function::plain(&Code { call: consume, release: nothing }) }
}
fn recorded(at: *mut (), n: i32, action: Action) -> Result<(), Failure> {
    record(n);
    consume(at, action)
}
pub fn consumer() -> Consumer {
    unsafe { Function::plain(&Code { call: recorded, release: nothing }) }
}
pub fn generic_consumer<T>() -> Consumer { consumer() }
unsafe fn first_call(_: *mut (), action: *const Action) -> Result<Forward, Failure> {
    // The caller lends the action for this invocation. Forward keeps nothing.
    run(unsafe { &*action })?;
    Ok(forward())
}
pub fn nested() -> Nested {
    unsafe { Function::plain(&Code { call: first_call, release: nothing }) }
}
// later_call owns a boxed Action. This call borrows it only until return.
// The matching free::<Action> entry consumes it after the last call.
unsafe fn delayed(at: *mut ()) -> Result<Text, Failure> {
    run(unsafe { &*at.cast::<Action>() })?;
    Ok(Text::literal("called"))
}
pub fn later_call(action: Action) -> Later {
    unsafe { Function::owned(action, &Code { call: delayed, release: free::<Action> }) }
}

pub fn right_from(value: i32) -> Right { Right(value) }
pub fn offset(left: &Left, value: i32) -> i32 { left.0.wrapping_add(value) }
pub fn local() -> i32 { NOTES.with_borrow(|items| items.len() as i32) }
pub fn under(root: &Text, paths: &[Text]) -> Text {
    if paths.is_empty() { return root.clone(); }
    Text::from(format!("{}/{}", root.as_str(), join(paths).as_str()).as_str())
}

#[derive(Clone)]
pub struct Log(std::sync::Arc<std::sync::Mutex<Vec<Text>>>);
pub fn from_parts(paths: &[Text]) -> Log {
    Log(std::sync::Arc::new(std::sync::Mutex::new(paths.to_vec())))
}
pub fn log(name: &Text, tags: &[Text]) -> Log { from_parts(&[under(name, tags)]) }
pub fn log_add(handle: &Log, level: i32, parts: &[Text]) {
    handle.0.lock().unwrap().push(Text::from(format!("{} {}", level, join(parts).as_str()).as_str()));
}
