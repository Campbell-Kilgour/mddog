//! The terminal on Windows: the console's input and output buffers (`CONIN$` and `CONOUT$`), switched to raw VT
//! input and UTF-8. `term` uses this module or `unix` through the same functions.
//!
//! The console reports its size in cells only. mddog needs the pane's pixels too, so it turns on in-band size
//! reports (mode 2048): the terminal sends `CSI 48 ; rows ; cols ; ypix ; xpix t` at once and after each resize,
//! the input reader passes each report to `remember_size`, and `size_of` answers with the latest one.
use std::fs::{File, OpenOptions};
use std::io;
use std::os::windows::io::{AsHandle, AsRawHandle};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{HANDLE, WAIT_OBJECT_0};
use windows_sys::Win32::Globalization::CP_UTF8;
use windows_sys::Win32::System::Console::{
    CONSOLE_SCREEN_BUFFER_INFO, CTRL_BREAK_EVENT, CTRL_C_EVENT, DISABLE_NEWLINE_AUTO_RETURN, ENABLE_PROCESSED_OUTPUT, ENABLE_VIRTUAL_TERMINAL_INPUT, ENABLE_VIRTUAL_TERMINAL_PROCESSING,
    FlushConsoleInputBuffer, GetConsoleCP, GetConsoleMode, GetConsoleOutputCP, GetConsoleScreenBufferInfo, INPUT_RECORD, KEY_EVENT, PeekConsoleInputW, ReadConsoleInputW, SetConsoleCP,
    SetConsoleCtrlHandler, SetConsoleMode, SetConsoleOutputCP,
};
use windows_sys::Win32::System::Threading::WaitForSingleObject;

use super::Size;

/// The files a child program, such as the editor, takes its keys from and writes to.
pub const TTY_IN: &str = "CONIN$";
pub const TTY_OUT: &str = "CONOUT$";

pub const SIZE_REPORTS_ON: &str = "\x1b[?2048h";
pub const SIZE_REPORTS_OFF: &str = "\x1b[?2048l";

/// The latest in-band size report. Kept for the whole run, so a size read after the screen is left still has pixels.
static REPORTED: Mutex<Option<Size>> = Mutex::new(None);

/// The console modes and code pages `restore` puts back.
#[derive(Clone, Copy)]
pub struct Saved {
    input_mode: u32,
    output_mode: u32,
    input_code_page: u32,
    output_code_page: u32,
}

fn handle(f: &impl AsRawHandle) -> HANDLE {
    f.as_raw_handle().cast()
}

/// The console as (input, output). Both are opened for reading and writing, which setting a console mode needs.
pub fn open() -> io::Result<(File, File)> {
    let input = OpenOptions::new().read(true).write(true).open(TTY_IN)?;
    let out = OpenOptions::new().read(true).write(true).open(TTY_OUT)?;
    Ok((input, out))
}

/// Switches the console to raw VT input (no line editing, echo or Ctrl-C signal; keys and replies arrive as
/// escape sequences), VT output that leaves line feeds alone, and UTF-8 both ways. Returns what it had.
pub fn raw(input: &File, out: &File) -> io::Result<Saved> {
    let (input, out) = (handle(input), handle(out));
    let (mut input_mode, mut output_mode) = (0, 0);
    // SAFETY: both handles are open console buffers, and the modes are written through valid pointers.
    unsafe {
        if GetConsoleMode(input, &mut input_mode) == 0 || GetConsoleMode(out, &mut output_mode) == 0 {
            return Err(io::Error::last_os_error());
        }
        let saved = Saved { input_mode, output_mode, input_code_page: GetConsoleCP(), output_code_page: GetConsoleOutputCP() };
        let output = ENABLE_PROCESSED_OUTPUT | ENABLE_VIRTUAL_TERMINAL_PROCESSING | DISABLE_NEWLINE_AUTO_RETURN;
        if SetConsoleMode(input, ENABLE_VIRTUAL_TERMINAL_INPUT) == 0 || SetConsoleMode(out, output) == 0 || SetConsoleCP(CP_UTF8) == 0 || SetConsoleOutputCP(CP_UTF8) == 0 {
            let error = io::Error::last_os_error();
            restore_handles(input, out, &saved);
            return Err(error);
        }
        Ok(saved)
    }
}

pub fn restore(input: &File, out: &File, saved: &Saved) {
    restore_handles(handle(input), handle(out), saved);
}

fn restore_handles(input: HANDLE, out: HANDLE, saved: &Saved) {
    // SAFETY: both handles are open console buffers, and the calls take plain integers.
    unsafe {
        SetConsoleMode(input, saved.input_mode);
        SetConsoleMode(out, saved.output_mode);
        SetConsoleCP(saved.input_code_page);
        SetConsoleOutputCP(saved.output_code_page);
    }
}

/// Drops input the viewer read no further, so it doesn't reach the shell.
pub fn discard_input(input: &File) {
    // SAFETY: input is an open console input buffer.
    unsafe { FlushConsoleInputBuffer(handle(input)) };
}

/// Keeps an in-band size report for `size_of`.
pub fn remember_size(size: Size) {
    *REPORTED.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = Some(size);
}

/// The latest in-band size report, else the console's size in cells with no pixels.
pub fn size_of(f: impl AsHandle) -> Size {
    if let Some(size) = *REPORTED.lock().unwrap_or_else(std::sync::PoisonError::into_inner) {
        return size;
    }
    // SAFETY: the info is plain integers, so all zeros is valid, and a handle that isn't a console only fails.
    let info = unsafe {
        let mut info: CONSOLE_SCREEN_BUFFER_INFO = std::mem::zeroed();
        GetConsoleScreenBufferInfo(handle(&f.as_handle()), &mut info);
        info
    };
    let cells = |low: i16, high: i16| u16::try_from(i32::from(high) - i32::from(low) + 1).unwrap_or(0);
    let window = info.srWindow;
    Size { cols: cells(window.Left, window.Right), rows: cells(window.Top, window.Bottom), xpix: 0, ypix: 0 }
}

/// Whether a read of the console input would return bytes within `timeout`. The input handle also wakes for focus
/// and other events that a read skips and keeps waiting past, so those are taken off the queue here instead.
pub fn readable(f: impl AsHandle, timeout: Duration) -> bool {
    let input = handle(&f.as_handle());
    let until = Instant::now() + timeout;
    loop {
        let wait = u32::try_from(until.saturating_duration_since(Instant::now()).as_millis()).unwrap_or(u32::MAX);
        // SAFETY: input is an open handle, and the wait takes plain integers.
        if unsafe { WaitForSingleObject(input, wait) } != WAIT_OBJECT_0 {
            return false;
        }
        // SAFETY: INPUT_RECORD is plain integers, so all zeros is valid, and both calls write at most `records.len()`.
        unsafe {
            let mut records: [INPUT_RECORD; 64] = std::mem::zeroed();
            let mut n = 0;
            if PeekConsoleInputW(input, records.as_mut_ptr(), records.len() as u32, &mut n) == 0 {
                return true;
            }
            let typed = |r: &INPUT_RECORD| u32::from(r.EventType) == KEY_EVENT && r.Event.KeyEvent.bKeyDown != 0 && r.Event.KeyEvent.uChar.UnicodeChar != 0;
            if records[..n as usize].iter().any(typed) {
                return true;
            }
            ReadConsoleInputW(input, records.as_mut_ptr(), n, &mut n);
        }
        if Instant::now() >= until {
            return false;
        }
    }
}

/// What `on_console_event` was told: a Ctrl-C or Ctrl-Break (`Interrupt`), or a console close, logoff or shutdown
/// (`End`). These take the place of `SIGINT`, and of `SIGTERM` and `SIGHUP`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ConsoleEvent {
    Interrupt,
    End,
}

type ConsoleHandler = Box<dyn Fn(ConsoleEvent) + Send + Sync>;

static CONSOLE_HANDLER: OnceLock<ConsoleHandler> = OnceLock::new();

/// Calls `handler` for each console event, on a thread Windows starts for it, in place of the default that ends
/// the process. Only the first handler a run sets is kept. After an `End`, the handler's thread waits for the
/// process to exit, since Windows ends the process as soon as it returns; the main thread then cleans up and exits.
pub fn on_console_event(handler: impl Fn(ConsoleEvent) + Send + Sync + 'static) {
    if CONSOLE_HANDLER.set(Box::new(handler)).is_ok() {
        // SAFETY: on_ctrl is a valid handler for the whole run, and it reads only the static set above.
        unsafe { SetConsoleCtrlHandler(Some(on_ctrl), 1) };
    }
}

unsafe extern "system" fn on_ctrl(kind: u32) -> i32 {
    let event = if kind == CTRL_C_EVENT || kind == CTRL_BREAK_EVENT { ConsoleEvent::Interrupt } else { ConsoleEvent::End };
    if let Some(handler) = CONSOLE_HANDLER.get() {
        handler(event);
    }
    if event == ConsoleEvent::End {
        loop {
            std::thread::park();
        }
    }
    1
}
