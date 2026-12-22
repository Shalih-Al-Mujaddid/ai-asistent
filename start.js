const { spawn } = require('child_process');
const readline = require('readline');
const electron = require('electron');

const child = spawn(electron, ['.'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  windowsHide: false
});

let closing = false;
let queue = Promise.resolve();
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true
});

function prompt() {
  if (!closing) {
    rl.setPrompt('Kamu > ');
    rl.prompt();
  }
}

async function sendCommand(text) {
  const deadline = Date.now() + 30000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch('http://127.0.0.1:47831/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Perintah gagal');
      console.log('\\nRey > ' + (typeof data.result === 'string' ? data.result : JSON.stringify(data.result)));
      return;
    } catch (error) {
      lastError = error;
      if (error.cause?.code !== 'ECONNREFUSED' && !/fetch failed/i.test(error.message)) break;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
  }
  console.log('\\nRey > Gagal: ' + (lastError?.message || 'Aplikasi belum siap'));
}

rl.on('line', line => {
  const text = line.trim();
  if (!text) return prompt();

  // Prompt langsung tersedia lagi. Eksekusi tetap antre agar perintah
  // tidak saling bertabrakan saat Rey masih menyelesaikan perintah sebelumnya.
  queue = queue.then(() => sendCommand(text)).catch(error => {
    console.error('\\nRey > Gagal:', error.message);
  });
  prompt();
});

child.on('exit', (code, signal) => {
  closing = true;
  rl.close();
  if (code !== 0) console.log('Rey Desktop berhenti (' + (signal || code) + ').');
});
child.on('error', error => {
  console.error('Gagal menjalankan Electron:', error.message);
  closing = true;
  rl.close();
});

process.on('SIGINT', () => {
  closing = true;
  rl.close();
  if (!child.killed) child.kill();
});

console.log('Menunggu Rey Desktop siap. Ketik perintah di sini.');
prompt();
