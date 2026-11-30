import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

function runStep(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', shell: isWindows });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with ${code}`));
    });
  });
}

function waitForVite(url, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (Date.now() - start > timeoutMs) {
            reject(new Error('Timed out waiting for Vite dev server'));
          } else {
            setTimeout(check, 250);
          }
        });
    };
    check();
  });
}

async function main() {
  await runStep(npmCmd, ['run', 'build:main']);

  const vite = spawn(npmCmd, ['exec', 'vite'], { stdio: 'inherit', shell: isWindows });
  await waitForVite('http://localhost:5173');

  const electronBin = path.resolve(
    process.cwd(),
    'node_modules',
    '.bin',
    isWindows ? 'electron.cmd' : 'electron'
  );
  if (!fs.existsSync(electronBin)) {
    throw new Error('Electron binary not found');
  }

  const electronProc = spawn(electronBin, ['.'], {
    stdio: 'inherit',
    shell: isWindows,
    env: {
      ...process.env,
      VITE_DEV_SERVER_URL: 'http://localhost:5173',
    },
  });

  const cleanup = () => {
    if (!vite.killed) vite.kill();
    if (!electronProc.killed) electronProc.kill();
  };

  electronProc.on('exit', () => {
    cleanup();
    process.exit(0);
  });

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
