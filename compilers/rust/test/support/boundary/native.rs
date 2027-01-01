use std::cell::RefCell;
use tsonic_runtime::sequence::{Advance, Sequence};
use tsonic_runtime::Failure;

thread_local! {
    static NOTES: RefCell<Vec<i32>> = const { RefCell::new(Vec::new()) };
    static SAVED: RefCell<Option<Box<dyn FnOnce() -> Result<i32, Failure>>>> = const { RefCell::new(None) };
}

// The test client owns the event log across calls. Reserve it alongside
// lazy statics before measuring, and retain that allocation on drain.
pub fn prepare() { NOTES.with_borrow_mut(|items| items.reserve(256)); }
pub fn record(value: i32) { NOTES.with_borrow_mut(|items| items.push(value)); }
// A long run leaves no storage behind that a later measurement would count.
pub fn notes() -> Vec<i32> { NOTES.with_borrow_mut(|items| std::mem::replace(items, Vec::with_capacity(256))) }
pub fn drain() -> i32 { notes().into_iter().fold(0, i32::wrapping_add) }
pub fn fail_close() -> Result<(), Failure> {
    record(1);
    Err(Failure::new("close", "boundary.ts"))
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

pub fn started(items: Sequence<i32>) -> Sequence<i32> {
    let Advance::Item(rest, _) = items.next() else { panic!("Expected a yield before release") };
    rest
}
pub fn close_started(items: Sequence<i32>) -> Result<(), Failure> { items.close() }

pub fn make(value: i32) -> B { B(std::rc::Rc::new(value)) }
pub fn value(handle: &B) -> i32 { *handle.0 }

pub fn same<T>(value: T) -> T { value }
pub fn first<T: ?Sized>(n: i32, _: &T) -> i32 { n }
pub fn size(path: &str) -> i32 { path.chars().count() as i32 }
pub fn join(paths: &[String]) -> String {
    paths.join("/")
}
pub fn mode(name: &str) -> i32 {
    match name { "r" => 1, "w" => 2, _ => panic!("unknown mode") }
}
pub fn stop() -> Result<core::convert::Infallible, Failure> {
    Err(Failure::new("stop", "boundary.ts"))
}

#[derive(Clone)]
pub struct Stats(std::sync::Arc<String>);
pub fn stats(path: &str) -> Stats { Stats(std::sync::Arc::new(path.to_owned())) }
pub fn stats_size(file: &Stats) -> f64 { f64::from(size(&file.0)) }
pub fn stats_time(_: &Stats, zone: &str) -> f64 { f64::from(size(zone)) }

#[derive(Clone)]
pub struct Point { pub x: i32, pub y: Option<String> }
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

pub struct It<T>(String, std::marker::PhantomData<T>);
pub fn iterator<T>() -> It<T> { It(String::from("empty"), std::marker::PhantomData) }
pub fn next<T>(_: &mut It<T>) -> Result<Option<T>, Failure> { Ok(None) }
pub fn name<T>(it: &It<T>) -> &str { &it.0 }

use tsonic_runtime::Unknown;
thread_local! {
    static VALUES: RefCell<Vec<(String, Unknown)>> = const { RefCell::new(Vec::new()) };
}
pub fn write_unknown(key: &str, value: &Unknown) {
    VALUES.with_borrow_mut(|items| {
        items.retain(|(k, _)| k != key);
        items.push((key.to_owned(), value.clone()));
    });
}
pub fn read_unknown(key: &str) -> Unknown {
    VALUES.with_borrow(|items| items.iter().find(|(k, _)| k == key)
        .map_or_else(Unknown::absent, |(_, v)| v.clone()))
}
pub fn finish() { drop(VALUES.take()); }

pub fn invoke<T>(f: impl FnOnce() -> Result<i32, Failure>) -> Result<i32, Failure> { f() }
pub fn map(items: &[String], f: impl Fn(&str) -> Result<String, Failure>) -> Result<Vec<String>, Failure> {
    items.iter().map(String::as_str).map(f).collect()
}

pub fn right_from(value: i32) -> Right { Right(value) }
pub fn offset(left: &Left, value: i32) -> i32 { left.0.wrapping_add(value) }
pub fn local() -> i32 { NOTES.with_borrow(|items| items.len() as i32) }
pub fn under(root: &str, paths: &[String]) -> String {
    if paths.is_empty() { return root.to_owned(); }
    format!("{}/{}", root, join(paths))
}

#[derive(Clone)]
pub struct Log(std::sync::Arc<std::sync::Mutex<Vec<String>>>);
pub fn from_parts(paths: &[String]) -> Log {
    Log(std::sync::Arc::new(std::sync::Mutex::new(paths.to_vec())))
}
pub fn log(name: &str, tags: &[String]) -> Log { from_parts(&[under(name, tags)]) }
pub fn log_add(handle: &Log, level: i32, parts: &[String]) {
    handle.0.lock().unwrap().push(format!("{} {}", level, join(parts)));
}
