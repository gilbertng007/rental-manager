import { app, BrowserWindow, shell } from 'electron';
import { fileURLToPath } from 'url';
import path from 'path';
import { fork } from 'child_process';
import net from 'net';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow = null;
let serverProcess = null;
let serverPort = null;

function getPort(startPort) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(startPort || 3001, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', () => resolve(getPort((startPort || 3001) + 1)));
  });
}

function startServer() {
  return new Promise((resolve) => {
    getPort(3001).then((port) => {
      serverPort = port;
      const serverPath = path.join(__dirname, '..', 'server', 'index.js');
      const userDataPath = app.getPath('userData');
      const env = { ...process.env, PORT: String(port), ELECTRON: 'true', USER_DATA_PATH: userDataPath };

      serverProcess = fork(serverPath, [], { env, silent: true });

      let started = false;
      serverProcess.stdout.on('data', (data) => {
        const msg = data.toString();
        if (!started && msg.includes('服务器已启动')) {
          started = true;
          resolve(port);
        }
      });

      serverProcess.stderr.on('data', (data) => {
        console.error('Server:', data.toString());
      });

      serverProcess.on('error', (err) => {
        console.error('Failed to start server:', err);
      });

      setTimeout(() => {
        if (!started) resolve(port);
      }, 4000);
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: '收租管理系统',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL(`http://localhost:${serverPort}`);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await startServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
  app.quit();
});

app.on('before-quit', () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});
