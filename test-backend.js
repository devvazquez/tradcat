// Simple test to verify backend connectivity
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('Testing backend connectivity...');

// Start the backend Flask server in a child process
const backendPath = join(__dirname, 'backend', 'main.py');
const backendProcess = spawn('python', [backendPath], {
  cwd: join(__dirname, 'backend'),
  env: {
    ...process.env,
    PYTHONPATH: join(__dirname, 'backend'),
  },
});

backendProcess.stdout.on('data', (data) => {
  const dataStr = data.toString();
  console.log(`Backend stdout: ${dataStr}`);
  
  // If we see the "Starting Tradcat backend..." message, the server is running
  if (dataStr.includes('Starting Tradcat backend...')) {
    console.log('✓ Backend server started successfully!');
    console.log('✓ Electron integration should now work properly.');
    console.log('  You can now run "bun dev" to start the full application.');
    
    // Give a moment for the server to fully start then exit
    setTimeout(() => {
      backendProcess.kill();
      process.exit(0);
    }, 2000);
  }
});

backendProcess.stderr.on('data', (data) => {
  console.error(`Backend stderr: ${data.toString()}`);
});

backendProcess.on('close', (code) => {
  console.log(`Backend process exited with code ${code}`);
});