import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  GlobalShortcutConfig,
  GlobalShortcutKey,
  ShortcutStatus,
  UpdateState,
  VeltSettings,
  WindowPositionMode,
} from '../../shared/types';

interface SettingsModalProps {
  open: boolean;
  settings: VeltSettings;
  shortcuts: ShortcutStatus[];
  updateState: UpdateState;
  unpinnedCount: number;
  pinnedCount: number;
  onClose: () => void;
  onUpdateSettings: (partial: Partial<VeltSettings>) => void;
  onClearUnpinned: () => void;
  onExportBackup: () => void;
  onImportBackup: () => void;
  onCheckForUpdates: () => void;
  onDownloadUpdate: () => void;
  onQuitAndInstallUpdate: () => void;
}

type SettingsTab = 'general' | 'shortcuts' | 'privacy' | 'backup';

const HISTORY_CAP_OPTIONS = [200, 500, 1000, 2000, 3000];
const AUTO_EXPIRE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Never' },
  { value: 1, label: '1 Hour' },
  { value: 6, label: '6 Hours' },
  { value: 12, label: '12 Hours' },
  { value: 24, label: '24 Hours' },
  { value: 168, label: '7 Days' },
  { value: 720, label: '30 Days' },
  { value: 2160, label: '90 Days' },
];
const DEFAULT_EXCLUDED = ['KeePass.exe', 'Bitwarden.exe', '1Password.exe'];
const DEFAULT_SHORTCUTS: GlobalShortcutConfig = {
  toggleWindow: 'Alt+V',
  toggleFloating: 'Alt+B',
  togglePause: 'Alt+P',
  convertClipboard: 'Alt+L',
  screenOcr: 'Alt+X',
  screenColorPicker: 'Alt+C',
  pasteQueueNext: 'Alt+Q',
  cleanClipboard: '',
};

const SHORTCUT_META: Array<{ key: GlobalShortcutKey; label: string }> = [
  { key: 'toggleWindow', label: 'Show / Hide Velt Window' },
  { key: 'screenOcr', label: 'Screen Region OCR & QR (AR + EN)' },
  { key: 'screenColorPicker', label: 'Screen Color Picker (#HEX)' },
  { key: 'pasteQueueNext', label: 'Paste Next from Queue (FIFO)' },
  { key: 'convertClipboard', label: 'Convert Clipboard AR ↔ EN' },
  { key: 'togglePause', label: 'Pause / Incognito Mode' },
  { key: 'toggleFloating', label: 'Toggle Floating Button' },
  { key: 'cleanClipboard', label: 'Quick Clean Clipboard Text' },
];

function formatKeyEventToAccelerator(e: ReactKeyboardEvent<HTMLButtonElement>): string | null {
  const ignoredKeys = new Set(['Control', 'Alt', 'Shift', 'Meta', 'OS', 'CapsLock', 'Tab']);
  if (ignoredKeys.has(e.key)) return null;

  const modifiers: string[] = [];
  if (e.ctrlKey) modifiers.push('Ctrl');
  if (e.altKey) modifiers.push('Alt');
  if (e.shiftKey) modifiers.push('Shift');

  if (modifiers.length === 0) return null;

  let keyName = e.key;
  if (keyName === ' ') keyName = 'Space';
  else if (keyName.length === 1) keyName = keyName.toUpperCase();
  else if (keyName === 'ArrowUp') keyName = 'Up';
  else if (keyName === 'ArrowDown') keyName = 'Down';
  else if (keyName === 'ArrowLeft') keyName = 'Left';
  else if (keyName === 'ArrowRight') keyName = 'Right';

  return `${modifiers.join('+')}+${keyName}`;
}

export function SettingsModal({
  open,
  settings,
  shortcuts,
  updateState,
  unpinnedCount,
  pinnedCount,
  onClose,
  onUpdateSettings,
  onClearUnpinned,
  onExportBackup,
  onImportBackup,
  onCheckForUpdates,
  onDownloadUpdate,
  onQuitAndInstallUpdate,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [confirmClear, setConfirmClear] = useState(false);
  const [recordingKey, setRecordingKey] = useState<GlobalShortcutKey | null>(null);
  const [newExcludedApp, setNewExcludedApp] = useState('');

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      setRecordingKey(null);
    }
  }, [open]);

  if (!open) return null;

  const statusByKey = new Map(shortcuts.map((s) => [s.key, s]));

  const handleAddExcluded = () => {
    const trimmed = newExcludedApp.trim();
    if (!trimmed) return;
    const normalized = trimmed.toLowerCase().endsWith('.exe') ? trimmed : `${trimmed}.exe`;
    if (settings.excludedApps.some((a) => a.toLowerCase() === normalized.toLowerCase())) {
      setNewExcludedApp('');
      return;
    }
    onUpdateSettings({ excludedApps: [...settings.excludedApps, normalized] });
    setNewExcludedApp('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={() => {
        setConfirmClear(false);
        setRecordingKey(null);
        onClose();
      }}
    >
      <div
        className="velt-pop-in overscroll-contain flex w-full max-w-lg flex-col rounded-2xl border border-[#E4E6EB] bg-white shadow-2xl dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E4E6EB] px-4 py-3 dark:border-[#2A2A2E]">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[#4F6CC7]" aria-hidden="true" />
            <h2 id="settings-title" className="text-sm font-semibold text-[#111827] dark:text-[#ECECEF]">
              Velt Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              setRecordingKey(null);
              onClose();
            }}
            aria-label="Close settings"
            className="velt-motion rounded-md p-1 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex gap-1 border-b border-[#E4E6EB] px-4 py-2 text-xs dark:border-[#2A2A2E]"
        >
          {(
            [
              ['general', 'General'],
              ['shortcuts', 'Shortcuts'],
              ['privacy', 'Privacy'],
              ['backup', 'Backup'],
            ] as Array<[SettingsTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setRecordingKey(null);
                setTab(id);
              }}
              className={`velt-motion rounded-md px-2.5 py-1 font-medium ${
                tab === id
                  ? 'bg-[#4F6CC7] text-white'
                  : 'text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="velt-scroll h-[360px] space-y-3 overflow-y-auto p-4 text-xs">
          {tab === 'general' ? (
            <>
              <div className="space-y-2 rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
                  <div>
                    <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                      Launch at Windows Startup
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                      Start Velt silently in the system tray on sign-in
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.launchAtStartup}
                    onChange={(e) => onUpdateSettings({ launchAtStartup: e.target.checked })}
                    className="h-4 w-4 accent-[#4F6CC7]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#E4E6EB] pt-2.5 dark:border-[#2A2A2E]">
                  <div>
                    <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                      Floating Launcher Button
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                      Borderless magnetic edge-snapping button ({settings.shortcuts.toggleFloating || 'Unset'})
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.floatingEnabled}
                    onChange={(e) => onUpdateSettings({ floatingEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#4F6CC7]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#E4E6EB] pt-2.5 dark:border-[#2A2A2E]">
                  <div>
                    <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                      Pause / Incognito Mode
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                      Suspend clipboard capture immediately ({settings.shortcuts.togglePause || 'Unset'})
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.paused}
                    onChange={(e) => onUpdateSettings({ paused: e.target.checked })}
                    className="h-4 w-4 accent-[#4F6CC7]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#E4E6EB] pt-2.5 dark:border-[#2A2A2E]">
                  <div>
                    <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                      Keep Pinned Items on Top
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                      Float pinned items above unpinned history while preserving order
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.keepPinnedOnTop}
                    onChange={(e) => onUpdateSettings({ keepPinnedOnTop: e.target.checked })}
                    className="h-4 w-4 accent-[#4F6CC7]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#E4E6EB] pt-2.5 dark:border-[#2A2A2E]">
                  <div>
                    <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                      Always Paste as Plain Text
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                      Make Enter strip formatting (Shift+Enter pastes original)
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.alwaysPastePlainText}
                    onChange={(e) => onUpdateSettings({ alwaysPastePlainText: e.target.checked })}
                    className="h-4 w-4 accent-[#4F6CC7]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                  <label
                    htmlFor="theme-select"
                    className="block font-medium text-[#111827] dark:text-[#ECECEF]"
                  >
                    Theme (Ctrl+D)
                  </label>
                  <select
                    id="theme-select"
                    value={settings.theme}
                    onChange={(e) =>
                      onUpdateSettings({ theme: e.target.value === 'light' ? 'light' : 'dark' })
                    }
                    className="mt-2 w-full rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                  >
                    <option value="dark">Dark (#121214)</option>
                    <option value="light">Light</option>
                  </select>
                </div>

                <div className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                  <label
                    htmlFor="cap-select"
                    className="block font-medium text-[#111827] dark:text-[#ECECEF]"
                  >
                    Unpinned History Limit
                  </label>
                  <select
                    id="cap-select"
                    value={settings.historyCap}
                    onChange={(e) => onUpdateSettings({ historyCap: Number(e.target.value) })}
                    className="mt-2 w-full rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                  >
                    {HISTORY_CAP_OPTIONS.map((cap) => (
                      <option key={cap} value={cap}>
                        {cap} items
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                  <label
                    htmlFor="window-position-select"
                    className="block font-medium text-[#111827] dark:text-[#ECECEF]"
                  >
                    Window Position
                  </label>
                  <p className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                    Summon via {settings.shortcuts.toggleWindow || 'Alt+V'}
                  </p>
                  <select
                    id="window-position-select"
                    value={settings.windowPositionMode}
                    onChange={(e) =>
                      onUpdateSettings({
                        windowPositionMode: e.target.value as WindowPositionMode,
                      })
                    }
                    className="mt-2 w-full rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                  >
                    <option value="center">Center of Monitor</option>
                    <option value="cursor">Near Mouse Cursor</option>
                  </select>
                </div>

                <div className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                  <label
                    htmlFor="auto-expire-select"
                    className="block font-medium text-[#111827] dark:text-[#ECECEF]"
                  >
                    History Auto-Expire
                  </label>
                  <select
                    id="auto-expire-select"
                    value={settings.autoExpireHours ?? 0}
                    onChange={(e) => onUpdateSettings({ autoExpireHours: Number(e.target.value) })}
                    className="mt-2 w-full rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                  >
                    {AUTO_EXPIRE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[10.5px] text-[#6B7280] dark:text-[#8E8E93]">
                    Pinned items & snippets are never auto-deleted.
                  </p>
                </div>
              </div>

              {/* Updates Row */}
              <div className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-medium text-[#111827] dark:text-[#ECECEF]">
                      <span>Updates</span>
                      <span className="rounded bg-[#4F6CC7]/12 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#4F6CC7] dark:text-[#7A93E6]">
                        v{updateState.currentVersion}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                      {updateState.status === 'checking'
                        ? 'Checking GitHub Releases…'
                        : updateState.status === 'available'
                          ? `Update v${updateState.availableVersion ?? ''} is available`
                          : updateState.status === 'not-available'
                            ? 'You are on the latest version'
                            : updateState.status === 'downloading'
                              ? `Downloading update… ${updateState.progressPercent ?? 0}%`
                              : updateState.status === 'downloaded'
                                ? `v${updateState.availableVersion ?? ''} ready — restart to install`
                                : updateState.status === 'error'
                                  ? updateState.error ?? 'Update check failed'
                                  : 'Check for new releases on GitHub'}
                    </div>
                  </div>

                  {updateState.status === 'available' ? (
                    <button
                      type="button"
                      onClick={onDownloadUpdate}
                      className="shrink-0 rounded-lg bg-[#4F6CC7] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#435EB5]"
                    >
                      Download v{updateState.availableVersion}
                    </button>
                  ) : updateState.status === 'downloaded' ? (
                    <button
                      type="button"
                      onClick={onQuitAndInstallUpdate}
                      className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-500"
                    >
                      Restart & Install
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        updateState.status === 'checking' || updateState.status === 'downloading'
                      }
                      onClick={onCheckForUpdates}
                      className="shrink-0 rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#111827] hover:border-[#4F6CC7]/60 disabled:opacity-50 dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                    >
                      {updateState.status === 'checking' ? 'Checking…' : 'Check for Updates'}
                    </button>
                  )}
                </div>

                {updateState.status === 'downloading' ? (
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E6EB] dark:bg-[#2A2A2E]">
                    <div
                      className="h-full rounded-full bg-[#4F6CC7] transition-[width] duration-150"
                      style={{ width: `${updateState.progressPercent ?? 0}%` }}
                    />
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {tab === 'shortcuts' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                <span>Click a button and press a combo (Backspace clears optional hotkeys).</span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ shortcuts: { ...DEFAULT_SHORTCUTS } })}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F7F8FA] dark:text-[#ECECEF] dark:hover:bg-[#121214]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="divide-y divide-[#E4E6EB] rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] dark:divide-[#2A2A2E] dark:border-[#2A2A2E] dark:bg-[#121214]">
                {SHORTCUT_META.map(({ key, label }) => {
                  const status = statusByKey.get(key);
                  const isRecording = recordingKey === key;
                  const accel = settings.shortcuts[key];

                  return (
                    <div key={key} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div>
                        <div className="font-medium text-[#111827] dark:text-[#ECECEF]">{label}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-[10.5px]">
                          {!accel ? (
                            <span className="text-[#8E8E93]">Not assigned</span>
                          ) : status?.registered ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Registered
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3" /> Conflict / inactive
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {key === 'toggleWindow' && accel !== 'Alt+V' ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSettings({
                                shortcuts: { ...settings.shortcuts, toggleWindow: 'Alt+V' },
                              })
                            }
                            className="rounded border border-[#E4E6EB] px-2 py-1 text-[10.5px] font-medium text-[#6B7280] hover:border-[#4F6CC7]/60 hover:text-[#111827] dark:border-[#2A2A2E] dark:text-[#8E8E93] dark:hover:text-[#ECECEF]"
                          >
                            Reset to Alt+V
                          </button>
                        ) : null}
                        <button
                          type="button"
                          data-shortcut-recorder={isRecording ? 'true' : undefined}
                          onClick={() => setRecordingKey(isRecording ? null : key)}
                        onKeyDown={(e) => {
                          if (!isRecording) return;
                          e.preventDefault();
                          e.stopPropagation();
                          if (e.key === 'Escape') {
                            setRecordingKey(null);
                            return;
                          }
                          if (e.key === 'Backspace' || e.key === 'Delete') {
                            onUpdateSettings({
                              shortcuts: { ...settings.shortcuts, [key]: '' },
                            });
                            setRecordingKey(null);
                            return;
                          }
                          const nextAccel = formatKeyEventToAccelerator(e);
                          if (nextAccel) {
                            onUpdateSettings({
                              shortcuts: { ...settings.shortcuts, [key]: nextAccel },
                            });
                            setRecordingKey(null);
                          }
                        }}
                        className={`velt-motion min-w-[110px] rounded-lg border px-2.5 py-1 text-center font-mono text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] ${
                          isRecording
                            ? 'border-[#4F6CC7] bg-[#4F6CC7]/[0.15] text-[#435EB5] dark:text-[#7A93E6]'
                            : 'border-[#E4E6EB] bg-white text-[#111827] hover:border-[#4F6CC7]/60 dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]'
                        }`}
                      >
                        {isRecording ? 'Press keys…' : accel || 'Unset'}
                      </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {tab === 'privacy' ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11.5px] text-amber-900 dark:text-amber-200">
                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <div>
                  <div className="font-semibold">Sensitive Data Protection Active</div>
                  <p className="mt-0.5 opacity-90">
                    Credit cards (Luhn-verified) and API keys/tokens are blurred in Velt and
                    automatically deleted after 5 minutes.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                      App Exclusion List
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                      Copies made while these executables are focused are never recorded
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ excludedApps: [...DEFAULT_EXCLUDED] })}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#6B7280] hover:bg-white dark:text-[#8E8E93] dark:hover:bg-[#1A1A1E]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Defaults</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newExcludedApp}
                    onChange={(e) => setNewExcludedApp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddExcluded();
                      }
                    }}
                    placeholder="e.g. KeePassXC.exe"
                    className="flex-1 rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1.5 font-mono text-xs text-[#111827] focus:border-[#4F6CC7] focus:outline-none focus:ring-2 focus:ring-[#4F6CC7]/25 dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                  />
                  <button
                    type="button"
                    onClick={handleAddExcluded}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#4F6CC7] px-3 py-1.5 font-medium text-white hover:bg-[#435EB5]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {settings.excludedApps.map((exe) => (
                    <span
                      key={exe}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E6EB] bg-white px-2 py-1 font-mono text-[11px] text-[#111827] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF]"
                    >
                      <span>{exe}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${exe}`}
                        onClick={() =>
                          onUpdateSettings({
                            excludedApps: settings.excludedApps.filter((item) => item !== exe),
                          })
                        }
                        className="text-[#8E8E93] hover:text-rose-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {tab === 'backup' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                  Full Backup & Restore (.json)
                </div>
                <p className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#8E8E93]">
                  Save or restore Snippets, Pinned items, Collections, and Settings as a single JSON
                  file (merges cleanly without duplicates; sensitive items excluded).
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E4E6EB] bg-white px-3 py-2 font-medium text-[#111827] hover:bg-[#F7F8FA] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#ECECEF] dark:hover:bg-[#232329]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Backup</span>
                  </button>
                  <button
                    type="button"
                    onClick={onImportBackup}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#4F6CC7] px-3 py-2 font-medium text-white hover:bg-[#435EB5]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Import Backup</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] px-3 py-3 dark:border-[#2A2A2E] dark:bg-[#121214]">
                <div className="tabular-nums text-[#6B7280] dark:text-[#8E8E93]">
                  <div className="font-medium text-[#111827] dark:text-[#ECECEF]">
                    Storage Cleanup
                  </div>
                  <div className="text-[11px]">
                    {unpinnedCount} unpinned · {pinnedCount} pinned / snippets protected
                  </div>
                </div>
                {!confirmClear ? (
                  <button
                    type="button"
                    disabled={unpinnedCount === 0}
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 font-medium text-rose-600 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear All Except Pinned</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClearUnpinned();
                        setConfirmClear(false);
                      }}
                      className="rounded-lg bg-rose-600 px-2.5 py-1.5 font-medium text-white hover:bg-rose-500"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-lg border border-[#E4E6EB] px-2 py-1.5 text-[#111827] hover:bg-white dark:border-[#2A2A2E] dark:text-[#ECECEF] dark:hover:bg-[#1A1A1E]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
