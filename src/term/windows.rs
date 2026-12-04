//! The terminal on Windows: the console's input and output buffers (`CONIN$` and `CONOUT$`), switched to raw VT
//! input and UTF-8. `term` uses this module or `unix` through the same functions. Input is read as UTF-16 with
//! `ReadConsoleW`, since `ReadFile` loses non-ASCII characters on Windows 10.
//!
//! The console reports its size in cells only. mddog needs the pane's pixels too, so it turns on in-band size
//! reports (mode 2048): the terminal sends `CSI 48 ; rows ; cols ; ypix ; xpix t` at once and after each resize,
//! the input reader passes each report to `remember_size`, and `size_of` answers with the latest one. A console
//! without mode 2048 still sends its own window size event, which `readable` notes for `take_resize`.
use std::fs::{File, OpenOptions};
use std::io;
use std::os::windows::io::{AsHandle, AsRawHandle};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{HANDLE, WAIT_OBJECT_0};
use windows_sys::Win32::Globalization::CP_UTF8;
use windows_sys::Win32::System::Console::{
    CONSOLE_SCREEN_BUFFER_INFO, CTRL_BREAK_EVENT, CTRL_C_EVENT, DISABLE_NEWLINE_AUTO_RETURN, ENABLE_EXTENDED_FLAGS, ENABLE_MOUSE_INPUT, ENABLE_PROCESSED_OUTPUT, ENABLE_QUICK_EDIT_MODE,
    ENABLE_VIRTUAL_TERMINAL_INPUT, ENABLE_VIRTUAL_TERMINAL_PROCESSING, ENABLE_WINDOW_INPUT, FlushConsoleInputBuffer, GetConsoleCP, GetConsoleMode, GetConsoleOutputCP, GetConsoleScreenBufferInfo,
    INPUT_RECORD, KEY_EVENT, PeekConsoleInputW, ReadConsoleInputW, ReadConsoleW, SetConsoleCP, SetConsoleCtrlHandler, SetConsoleMode, SetConsoleOutputCP, WINDOW_BUFFER_SIZE_EVENT,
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

/// Whether `readable` saw the window change size since `take_resize`. A terminal without mode 2048, such as the
/// classic console, tells of a resize only this way.
static RESIZED: AtomicBool = AtomicBool::new(false);

/// The input mode `raw` sets: keys, replies and the mouse as VT sequences, and window size events. QuickEdit is off,
/// so a click reaches mddog instead of starting the console's own selection. The console takes the QuickEdit bit
/// only with `ENABLE_EXTENDED_FLAGS` set.
const RAW_INPUT: u32 = ENABLE_VIRTUAL_TERMINAL_INPUT | ENABLE_WINDOW_INPUT | ENABLE_MOUSE_INPUT | ENABLE_EXTENDED_FLAGS;

/// The input mode `restore` sets for the mode `raw` saved: with `ENABLE_EXTENDED_FLAGS` when QuickEdit was on, since
/// `GetConsoleMode` may leave that flag out and the console would then keep QuickEdit off.
const fn restored_input(saved: u32) -> u32 {
    if saved & ENABLE_QUICK_EDIT_MODE != 0 { saved | ENABLE_EXTENDED_FLAGS } else { saved }
}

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
        if SetConsoleMode(input, RAW_INPUT) == 0 || SetConsoleMode(out, output) == 0 || SetConsoleCP(CP_UTF8) == 0 || SetConsoleOutputCP(CP_UTF8) == 0 {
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
        SetConsoleMode(input, restored_input(saved.input_mode));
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
            let seen = sort_records(&records[..n as usize]);
            if seen.resized {
                RESIZED.store(true, Ordering::SeqCst);
            }
            if seen.typed {
                return true;
            }
            ReadConsoleInputW(input, records.as_mut_ptr(), n, &mut n);
        }
        if Instant::now() >= until {
            return false;
        }
    }
}

/// What a batch of console input records holds: a character a read returns, and a change of the window's size.
#[derive(Debug, Default, PartialEq, Eq)]
struct Records {
    typed: bool,
    resized: bool,
}

/// A character comes on a key press, or, for one typed as Alt and a number on the keypad, on the Alt key's release.
/// Every other release also carries its key's character, but a read skips it.
fn sort_records(records: &[INPUT_RECORD]) -> Records {
    const VK_MENU: u16 = 0x12;
    let typed = |r: &INPUT_RECORD| {
        // SAFETY: EventType says the console set the union's KeyEvent.
        u32::from(r.EventType) == KEY_EVENT && unsafe { r.Event.KeyEvent.uChar.UnicodeChar != 0 && (r.Event.KeyEvent.bKeyDown != 0 || r.Event.KeyEvent.wVirtualKeyCode == VK_MENU) }
    };
    Records { typed: records.iter().any(typed), resized: records.iter().any(|r| u32::from(r.EventType) == WINDOW_BUFFER_SIZE_EVENT) }
}

/// Turns the UTF-16 that `ReadConsoleW` returns into UTF-8. A pair split across two reads waits for its second half.
#[derive(Default)]
struct Utf16 {
    high: Option<u16>,
}

impl Utf16 {
    fn push(&mut self, units: &[u16], out: &mut Vec<u8>) {
        let mut all: Vec<u16> = self.high.take().into_iter().chain(units.iter().copied()).collect();
        if all.last().is_some_and(|u| (0xd800..0xdc00).contains(u)) {
            self.high = all.pop();
        }
        let text: String = char::decode_utf16(all).map(|c| c.unwrap_or(char::REPLACEMENT_CHARACTER)).collect();
        out.extend_from_slice(text.as_bytes());
    }
}

/// Whether the window changed size since the last call.
pub fn take_resize() -> bool {
    RESIZED.swap(false, Ordering::SeqCst)
}

/// Reads what the console has into `buf`, as UTF-8. Console input has no end, so this never returns false. In a
/// UTF-8 console on Windows 10, `ReadFile` returns a NUL in place of each non-ASCII character, so this reads UTF-16
/// with `ReadConsoleW`.
pub fn read(input: &mut File, buf: &mut Vec<u8>) -> io::Result<bool> {
    static DECODER: Mutex<Utf16> = Mutex::new(Utf16 { high: None });
    let mut units = [0u16; 2048];
    let mut n = 0;
    // SAFETY: input is an open console input buffer, ReadConsoleW writes at most `units.len()` units through a valid
    // pointer, and the null control argument is allowed.
    if unsafe { ReadConsoleW(handle(input), units.as_mut_ptr().cast(), units.len() as u32, &mut n, std::ptr::null()) } == 0 {
        return Err(io::Error::last_os_error());
    }
    DECODER.lock().unwrap_or_else(std::sync::PoisonError::into_inner).push(&units[..n as usize], buf);
    Ok(true)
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

/// The console control handler: Windows calls it on a thread of its own for each console event.
extern "system" fn on_ctrl(kind: u32) -> i32 {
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

#[cfg(test)]
mod tests {
    use super::*;
    use windows_sys::Win32::System::Console::{
        ENABLE_ECHO_INPUT, ENABLE_LINE_INPUT, ENABLE_MOUSE_INPUT, ENABLE_PROCESSED_INPUT, FOCUS_EVENT, INPUT_RECORD_0, KEY_EVENT_RECORD, KEY_EVENT_RECORD_0, WINDOW_BUFFER_SIZE_EVENT,
        WINDOW_BUFFER_SIZE_RECORD,
    };

    const VK_MENU: u16 = 0x12;

    fn key(vk: u16, c: char, down: bool) -> INPUT_RECORD {
        let event =
            KEY_EVENT_RECORD { bKeyDown: i32::from(down), wRepeatCount: 1, wVirtualKeyCode: vk, wVirtualScanCode: 0, uChar: KEY_EVENT_RECORD_0 { UnicodeChar: c as u16 }, dwControlKeyState: 0 };
        INPUT_RECORD { EventType: KEY_EVENT as u16, Event: INPUT_RECORD_0 { KeyEvent: event } }
    }

    fn resize() -> INPUT_RECORD {
        let size = windows_sys::Win32::System::Console::COORD { X: 100, Y: 30 };
        INPUT_RECORD { EventType: WINDOW_BUFFER_SIZE_EVENT as u16, Event: INPUT_RECORD_0 { WindowBufferSizeEvent: WINDOW_BUFFER_SIZE_RECORD { dwSize: size } } }
    }

    fn focus() -> INPUT_RECORD {
        let mut r = resize();
        r.EventType = FOCUS_EVENT as u16;
        r
    }

    #[test]
    fn a_key_down_with_a_character_is_typed_and_a_plain_key_up_is_not() {
        assert_eq!(sort_records(&[key(0x41, 'a', true)]), Records { typed: true, resized: false });
        assert_eq!(sort_records(&[key(0x41, 'a', false)]), Records::default(), "ReadConsoleW skips it, so a read would wait");
        assert_eq!(sort_records(&[key(0x10, '\0', true)]), Records::default(), "Shift alone types nothing");
        assert_eq!(sort_records(&[focus()]), Records::default());
    }

    #[test]
    fn an_alt_numpad_character_comes_on_the_alt_key_up() {
        assert_eq!(sort_records(&[key(VK_MENU, '\0', true), key(VK_MENU, 'é', false)]), Records { typed: true, resized: false });
        assert_eq!(sort_records(&[key(VK_MENU, '\0', false)]), Records::default(), "Alt let go with nothing composed");
    }

    #[test]
    fn a_window_size_event_is_a_resize() {
        assert_eq!(sort_records(&[focus(), resize()]), Records { typed: false, resized: true });
        assert_eq!(sort_records(&[resize(), key(0x41, 'a', true)]), Records { typed: true, resized: true });
    }

    #[test]
    fn utf16_from_the_console_turns_into_utf8_across_reads() {
        let mut d = Utf16::default();
        let mut out = Vec::new();
        d.push(&"aé\x1b[A".encode_utf16().collect::<Vec<_>>(), &mut out);
        assert_eq!(out, "aé\x1b[A".as_bytes());
        let pair: Vec<u16> = "😀".encode_utf16().collect();
        out.clear();
        d.push(&pair[..1], &mut out);
        assert!(out.is_empty(), "half a pair waits for the other half");
        d.push(&pair[1..], &mut out);
        assert_eq!(out, "😀".as_bytes());
        out.clear();
        d.push(&[0xdc00, b'x'.into()], &mut out);
        assert_eq!(out, "\u{fffd}x".as_bytes(), "a lone low half");
        out.clear();
        d.push(&[0xd800], &mut out);
        d.push(&[b'y'.into()], &mut out);
        assert_eq!(out, "\u{fffd}y".as_bytes(), "a high half with no low half after it");
    }

    #[test]
    fn raw_input_takes_the_mouse_from_quickedit_and_hears_resizes() {
        for on in [ENABLE_VIRTUAL_TERMINAL_INPUT, ENABLE_WINDOW_INPUT, ENABLE_MOUSE_INPUT, ENABLE_EXTENDED_FLAGS] {
            assert_eq!(RAW_INPUT & on, on, "{on:#x}");
        }
        for off in [ENABLE_QUICK_EDIT_MODE, ENABLE_LINE_INPUT, ENABLE_ECHO_INPUT, ENABLE_PROCESSED_INPUT] {
            assert_eq!(RAW_INPUT & off, 0, "{off:#x}");
        }
    }

    #[test]
    fn restore_gives_quickedit_back() {
        let had = ENABLE_PROCESSED_INPUT | ENABLE_LINE_INPUT | ENABLE_ECHO_INPUT | ENABLE_QUICK_EDIT_MODE;
        assert_eq!(restored_input(had), had | ENABLE_EXTENDED_FLAGS, "the console takes the QuickEdit bit only with ENABLE_EXTENDED_FLAGS");
        let without = ENABLE_PROCESSED_INPUT | ENABLE_LINE_INPUT;
        assert_eq!(restored_input(without), without);
    }
}
