import { app } from 'electron';
import type { AppUpdater } from 'electron-updater';
import type { UpdateState } from '../shared/types';

export class VeltUpdater {
  private state: UpdateState;
  private updater: AppUpdater | null = null;
  private onStateChange: (state: UpdateState) => void;
  private onBeforeInstall: () => void;

  constructor(options: {
    onStateChange: (state: UpdateState) => void;
    onBeforeInstall: () => void;
  }) {
    this.onStateChange = options.onStateChange;
    this.onBeforeInstall = options.onBeforeInstall;
    this.state = {
      status: 'idle',
      currentVersion: app.getVersion(),
    };
  }

  getState(): UpdateState {
    return this.state;
  }

  private setState(partial: Partial<UpdateState>): void {
    this.state = {
      ...this.state,
      ...partial,
      currentVersion: app.getVersion(),
    };
    this.onStateChange(this.state);
  }

  private async ensureInitialized(): Promise<AppUpdater> {
    if (this.updater) return this.updater;

    const { autoUpdater } = await import('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      this.setState({ status: 'checking', error: undefined, progressPercent: undefined });
    });

    autoUpdater.on('update-available', (info) => {
      this.setState({
        status: 'available',
        availableVersion: info?.version,
        progressPercent: undefined,
        error: undefined,
      });
    });

    autoUpdater.on('update-not-available', () => {
      this.setState({
        status: 'not-available',
        availableVersion: undefined,
        progressPercent: undefined,
        error: undefined,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      const pct = Math.max(0, Math.min(100, Math.round(progress?.percent ?? 0)));
      this.setState({
        status: 'downloading',
        progressPercent: pct,
        error: undefined,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.setState({
        status: 'downloaded',
        availableVersion: info?.version ?? this.state.availableVersion,
        progressPercent: 100,
        error: undefined,
      });
    });

    autoUpdater.on('error', (err) => {
      this.setState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to check for updates',
      });
    });

    this.updater = autoUpdater;
    return autoUpdater;
  }

  async checkForUpdates(): Promise<UpdateState> {
    if (!app.isPackaged) {
      this.setState({
        status: 'error',
        error: 'Update checks are only available in the installed release build.',
      });
      return this.state;
    }

    try {
      const updater = await this.ensureInitialized();
      this.setState({ status: 'checking', error: undefined });
      await updater.checkForUpdates();
    } catch (err) {
      this.setState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Unable to check for updates',
      });
    }
    return this.state;
  }

  async downloadUpdate(): Promise<{ ok: boolean; error?: string }> {
    if (!app.isPackaged) {
      return { ok: false, error: 'Only available in packaged builds.' };
    }
    try {
      const updater = await this.ensureInitialized();
      this.setState({ status: 'downloading', progressPercent: 0, error: undefined });
      await updater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed';
      this.setState({ status: 'error', error: msg });
      return { ok: false, error: msg };
    }
  }

  quitAndInstall(): void {
    if (!app.isPackaged || !this.updater) return;
    this.onBeforeInstall();
    this.updater.quitAndInstall(false, true);
  }
}
