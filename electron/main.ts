import { app, BrowserWindow, session, ipcMain } from 'electron'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { spawn } from 'child_process'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null
let backendProcess: any = null

function createWindow() {
  win = new BrowserWindow({
    backgroundColor: 'rgb(250 250 250)',
    icon: path.join(process.env.VITE_PUBLIC, 'electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })
  win.setMenuBarVisibility(false)

  // Configurar IPC para comunicación con el backend Flask
  ipcMain.handle('start-translating', async () => {
    console.log("called backend start-translating")
    try {
      // Return a static success response, don't make an HTTP call that could interfere with SSE
      return { success: true, message: 'Started transcription' };
    } catch (error) {
      console.error('Error en start-translating:', error);
      throw error;
    }
  })

  ipcMain.handle('stop-translating', async () => {
    console.log("called backend stop-translating")
    try {
      const response = await fetch('http://localhost:5000/stop', { method: 'GET' });
      return await response.json();
    } catch (error) {
      console.error('Error en stop-translating:', error);
      throw error;
    }
  })

  //Dar permiso para grabar.
  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      if (permission === 'media') {
        callback(true) // permitir
      }
    }
  )

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// Start the Python backend when the app is ready
function startBackend() {
  if (backendProcess) {
    console.log('Backend process already running');
    return;
  }

  const backendPath = path.join(__dirname, '../backend/main.py');
  const pythonPath = 'python'; // This assumes Python is in your PATH

  backendProcess = spawn(pythonPath, [backendPath], {
    cwd: path.join(__dirname, '../backend'),
    env: {
      ...process.env,
      PYTHONPATH: path.join(__dirname, '../backend'),
    },
  });

  backendProcess.stdout.on('data', (data: Buffer) => {
    console.log(`Backend stdout: ${data}`);
  });

  backendProcess.stderr.on('data', (data: Buffer) => {
    console.error(`Backend stderr: ${data}`);
  });

  backendProcess.on('close', (code: number) => {
    console.log(`Backend process exited with code ${code}`);
    backendProcess = null;
  });

  console.log('Backend process started');
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(() => {
  // Start the backend when the app is ready
  //startBackend();
  createWindow();
})

// Quit the app and stop the backend when quitting
app.on('before-quit', () => {
  if (backendProcess) {
    backendProcess.kill();
    backendProcess = null;
  }
});
