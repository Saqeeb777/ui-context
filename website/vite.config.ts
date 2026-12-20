import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function getGitInfo() {
  try {
    const lastUpdated = execSync('git log -1 --format=%cI', { encoding: 'utf8' }).trim();
    const commitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    return { lastUpdated, commitSha };
  } catch {
    return { lastUpdated: new Date().toISOString(), commitSha: 'local' };
  }
}

const gitInfo = getGitInfo();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __GIT_LAST_UPDATED__: JSON.stringify(gitInfo.lastUpdated),
    __GIT_COMMIT_SHA__: JSON.stringify(gitInfo.commitSha),
  },
  build: {
    sourcemap: false,
  },
});
