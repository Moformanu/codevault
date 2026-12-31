const { spawn } = require('node:child_process');

const electronBin = require('electron');
const child = spawn(electronBin, [__dirname], {
  stdio: 'inherit',
  env: { ...process.env, CODEVAULT_DEV_URL: process.env.CODEVAULT_DEV_URL || 'http://localhost:5173' },
});
child.on('exit', (code) => process.exit(code ?? 0));
