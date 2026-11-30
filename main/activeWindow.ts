import path from 'node:path';

export interface ActiveWindowInfo {
  sourceApp: string;
  sourceExe: string;
}

const APP_DISPLAY_NAMES: Record<string, string> = {
  'code.exe': 'VS Code',
  'code - insiders.exe': 'VS Code Insiders',
  'cursor.exe': 'Cursor',
  'antigravity.exe': 'Antigravity',
  'chrome.exe': 'Chrome',
  'msedge.exe': 'Edge',
  'firefox.exe': 'Firefox',
  'brave.exe': 'Brave',
  'opera.exe': 'Opera',
  'arc.exe': 'Arc',
  'windowsterminal.exe': 'Terminal',
  'wt.exe': 'Terminal',
  'powershell.exe': 'PowerShell',
  'pwsh.exe': 'PowerShell',
  'cmd.exe': 'Command Prompt',
  'explorer.exe': 'Explorer',
  'notepad.exe': 'Notepad',
  'notepad++.exe': 'Notepad++',
  'slack.exe': 'Slack',
  'discord.exe': 'Discord',
  'telegram.exe': 'Telegram',
  'whatsapp.exe': 'WhatsApp',
  'teams.exe': 'Teams',
  'ms-teams.exe': 'Teams',
  'notion.exe': 'Notion',
  'obsidian.exe': 'Obsidian',
  'figma.exe': 'Figma',
  'postman.exe': 'Postman',
  'winword.exe': 'Word',
  'excel.exe': 'Excel',
  'powerpnt.exe': 'PowerPoint',
  'outlook.exe': 'Outlook',
  'olk.exe': 'Outlook',
  'velt.exe': 'Velt',
  'electron.exe': 'Velt',
};

interface Win32Bindings {
  koffi: typeof import('koffi');
  INPUT: unknown;
  INPUT_SIZE: number;
  GetForegroundWindow: () => unknown;
  GetWindowThreadProcessId: (hwnd: unknown, lpdwProcessId: Uint32Array) => number;
  SetForegroundWindow: (hwnd: unknown) => boolean;
  IsIconic: (hwnd: unknown) => boolean;
  IsWindow: (hwnd: unknown) => boolean;
  ShowWindow: (hwnd: unknown, nCmdShow: number) => boolean;
  SendInput: (cInputs: number, pInputs: unknown[], cbSize: number) => number;
  OpenProcess: (dwDesiredAccess: number, bInheritHandle: boolean, dwProcessId: number) => unknown;
  QueryFullProcessImageNameW: (
    hProcess: unknown,
    dwFlags: number,
    lpExeName: Uint16Array,
    lpdwSize: Uint32Array
  ) => boolean;
  CloseHandle: (hObject: unknown) => boolean;
}

let cachedBindings: Win32Bindings | null = null;
let bindingsAttempted = false;

function getWin32Bindings(): Win32Bindings | null {
  if (bindingsAttempted) return cachedBindings;
  bindingsAttempted = true;

  if (process.platform !== 'win32') {
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const kernel32 = koffi.load('kernel32.dll');

    const KEYBDINPUT = koffi.struct('KEYBDINPUT', {
      wVk: 'uint16',
      wScan: 'uint16',
      dwFlags: 'uint32',
      time: 'uint32',
      dwExtraInfo: 'uintptr',
    });
    const HARDWAREINPUT = koffi.struct('HARDWAREINPUT', {
      uMsg: 'uint32',
      wParamL: 'uint16',
      wParamH: 'uint16',
    });
    const MOUSEINPUT = koffi.struct('MOUSEINPUT', {
      dx: 'int32',
      dy: 'int32',
      mouseData: 'uint32',
      dwFlags: 'uint32',
      time: 'uint32',
      dwExtraInfo: 'uintptr',
    });
    const INPUT_UNION = koffi.union('INPUT_UNION', {
      mi: MOUSEINPUT,
      ki: KEYBDINPUT,
      hi: HARDWAREINPUT,
    });
    const INPUT = koffi.struct('INPUT', {
      type: 'uint32',
      u: INPUT_UNION,
    });

    const GetForegroundWindow = user32.func('void* __stdcall GetForegroundWindow()');
    const GetWindowThreadProcessId = user32.func(
      'uint32 __stdcall GetWindowThreadProcessId(void* hWnd, _Out_ uint32* lpdwProcessId)'
    );
    const SetForegroundWindow = user32.func('bool __stdcall SetForegroundWindow(void* hWnd)');
    const IsIconic = user32.func('bool __stdcall IsIconic(void* hWnd)');
    const IsWindow = user32.func('bool __stdcall IsWindow(void* hWnd)');
    const ShowWindow = user32.func('bool __stdcall ShowWindow(void* hWnd, int nCmdShow)');
    const SendInput = user32.func(
      'uint32 __stdcall SendInput(uint32 cInputs, INPUT* pInputs, int cbSize)'
    );
    const OpenProcess = kernel32.func(
      'void* __stdcall OpenProcess(uint32 dwDesiredAccess, bool bInheritHandle, uint32 dwProcessId)'
    );
    const QueryFullProcessImageNameW = kernel32.func(
      'bool __stdcall QueryFullProcessImageNameW(void* hProcess, uint32 dwFlags, _Out_ uint16* lpExeName, _Inout_ uint32* lpdwSize)'
    );
    const CloseHandle = kernel32.func('bool __stdcall CloseHandle(void* hObject)');

    cachedBindings = {
      koffi,
      INPUT,
      INPUT_SIZE: koffi.sizeof(INPUT),
      GetForegroundWindow,
      GetWindowThreadProcessId,
      SetForegroundWindow,
      IsIconic,
      IsWindow,
      ShowWindow,
      SendInput,
      OpenProcess,
      QueryFullProcessImageNameW,
      CloseHandle,
    };
  } catch (err) {
    console.warn('[activeWindow] Failed to initialize koffi Win32 bindings:', err);
    cachedBindings = null;
  }

  return cachedBindings;
}

function formatAppName(exeName: string): string {
  const lower = exeName.toLowerCase();
  if (APP_DISPLAY_NAMES[lower]) {
    return APP_DISPLAY_NAMES[lower];
  }
  const base = exeName.replace(/\.exe$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return 'Windows';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const MAX_PATH_CHARS = 512;
const INPUT_KEYBOARD = 1;
const KEYEVENTF_KEYUP = 0x0002;
const VK_CONTROL = 0x11;
const VK_MENU = 0x12; // Alt
const VK_SHIFT = 0x10;
const VK_V = 0x56;
const SW_RESTORE = 9;

export function captureExternalForegroundHwnd(): unknown | null {
  const win32 = getWin32Bindings();
  if (!win32) return null;

  try {
    const hwnd = win32.GetForegroundWindow();
    if (!hwnd) return null;
    const pidBuf = new Uint32Array(1);
    win32.GetWindowThreadProcessId(hwnd, pidBuf);
    if (!pidBuf[0] || pidBuf[0] === process.pid) {
      return null;
    }
    return hwnd;
  } catch {
    return null;
  }
}

export function restoreForegroundWindow(hwnd: unknown | null): boolean {
  const win32 = getWin32Bindings();
  if (!win32 || !hwnd) return false;
  try {
    if (!win32.IsWindow(hwnd)) return false;
    if (win32.IsIconic(hwnd)) {
      win32.ShowWindow(hwnd, SW_RESTORE);
    }
    return win32.SetForegroundWindow(hwnd);
  } catch {
    return false;
  }
}

function makeKeyInput(vk: number, flags: number) {
  return {
    type: INPUT_KEYBOARD,
    u: {
      ki: {
        wVk: vk,
        wScan: 0,
        dwFlags: flags,
        time: 0,
        dwExtraInfo: 0,
      },
    },
  };
}

/**
 * Simulates Ctrl+V cleanly via Win32 SendInput, releasing any held Alt/Shift modifiers first
 * so global-hotkey-triggered pastes (like Alt+Q) do not send Alt+Ctrl+V.
 */
export function simulateCtrlV(): boolean {
  const win32 = getWin32Bindings();
  if (!win32) return false;
  try {
    const inputs = [
      makeKeyInput(VK_MENU, KEYEVENTF_KEYUP),
      makeKeyInput(VK_SHIFT, KEYEVENTF_KEYUP),
      makeKeyInput(VK_CONTROL, 0),
      makeKeyInput(VK_V, 0),
      makeKeyInput(VK_V, KEYEVENTF_KEYUP),
      makeKeyInput(VK_CONTROL, KEYEVENTF_KEYUP),
    ];
    const sent = win32.SendInput(inputs.length, inputs, win32.INPUT_SIZE);
    return sent === inputs.length;
  } catch (err) {
    console.warn('[activeWindow] SendInput failed:', err);
    return false;
  }
}

export function getActiveWindowInfo(): ActiveWindowInfo {
  const win32 = getWin32Bindings();
  if (!win32) {
    return { sourceApp: 'Windows', sourceExe: 'unknown' };
  }

  let hProcess: unknown = null;
  try {
    const hwnd = win32.GetForegroundWindow();
    if (!hwnd) {
      return { sourceApp: 'Windows', sourceExe: 'unknown' };
    }

    const pidBuf = new Uint32Array(1);
    win32.GetWindowThreadProcessId(hwnd, pidBuf);
    const pid = pidBuf[0];
    if (!pid) {
      return { sourceApp: 'Windows', sourceExe: 'unknown' };
    }

    if (pid === process.pid) {
      return { sourceApp: 'Velt', sourceExe: 'velt.exe' };
    }

    hProcess = win32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (!hProcess) {
      return { sourceApp: 'Windows', sourceExe: 'unknown' };
    }

    const pathBuf = new Uint16Array(MAX_PATH_CHARS);
    const sizeBuf = new Uint32Array([MAX_PATH_CHARS]);
    const ok = win32.QueryFullProcessImageNameW(hProcess, 0, pathBuf, sizeBuf);
    if (!ok || sizeBuf[0] === 0) {
      return { sourceApp: 'Windows', sourceExe: 'unknown' };
    }

    const fullPath = Buffer.from(pathBuf.buffer, 0, sizeBuf[0] * 2).toString('utf16le');
    const exeName = path.basename(fullPath);
    if (!exeName) {
      return { sourceApp: 'Windows', sourceExe: 'unknown' };
    }

    return {
      sourceApp: formatAppName(exeName),
      sourceExe: exeName,
    };
  } catch {
    return { sourceApp: 'Windows', sourceExe: 'unknown' };
  } finally {
    if (hProcess) {
      try {
        win32.CloseHandle(hProcess);
      } catch {
        // ignore handle cleanup errors
      }
    }
  }
}
