const { spawn } = require('child_process');
const path = require('path');

const rootDir = process.cwd();
const frontendDir = path.join(rootDir, 'frontend');

const services = [
  {
    name: 'api',
    color: '\x1b[33m',
    cwd: rootDir,
    command: 'npm run start:dev',
  },
  {
    name: 'web',
    color: '\x1b[36m',
    cwd: frontendDir,
    command: 'npm run dev',
  },
];

const reset = '\x1b[0m';
let shuttingDown = false;
const children = [];

function writePrefixed(service, chunk, stream) {
  const lines = chunk.toString().split(/\r?\n/);

  for (const line of lines) {
    if (!line) {
      continue;
    }

    stream.write(`${service.color}[${service.name}]${reset} ${line}\n`);
  }
}

function killChild(child) {
  if (!child || child.killed) {
    return;
  }

  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
      stdio: 'ignore',
    });
    return;
  }

  child.kill('SIGTERM');
}

function shutdown(exitCode) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  for (const child of children) {
    killChild(child);
  }

  setTimeout(() => {
    process.exit(exitCode);
  }, 300);
}

for (const service of services) {
  process.stdout.write(`${service.color}[${service.name}]${reset} starting ${service.command}\n`);

  const child = spawn(service.command, {
    cwd: service.cwd,
    env: process.env,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
  });

  child.stdout.on('data', (chunk) => writePrefixed(service, chunk, process.stdout));
  child.stderr.on('data', (chunk) => writePrefixed(service, chunk, process.stderr));

  child.on('exit', (code) => {
    if (shuttingDown) {
      return;
    }

    const exitCode = typeof code === 'number' ? code : 0;
    shutdown(exitCode === 0 ? 0 : exitCode);
  });

  child.on('error', (error) => {
    writePrefixed(service, error.message, process.stderr);
    shutdown(1);
  });

  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
