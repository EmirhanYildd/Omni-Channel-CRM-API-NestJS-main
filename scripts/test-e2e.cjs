const { spawnSync } = require('node:child_process');

const env = {
  ...process.env,
  NODE_ENV: process.env.NODE_ENV || 'test',
  DATABASE_URL:
    process.env.DATABASE_URL ||
    'postgresql://postgres:RSPassword123!@localhost:5432/omni_crm_test?schema=public',
  JWT_SECRET: process.env.JWT_SECRET || 'dev_secret',
};

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env,
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run('npx', ['prisma', 'migrate', 'reset', '--force', '--skip-seed']);
run('npx', ['jest', '--config', './test/jest-e2e.json', '--runInBand']);
