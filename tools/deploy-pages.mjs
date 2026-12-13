/**
 * Publish the built game to GitHub Pages (docs/MOBILE.md §4): builds dist/, then pushes it as the only commit
 * of the `gh-pages` branch, which Pages serves at https://almogb45.github.io/MysteryGame/.
 *
 * The branch holds nothing but the latest build, so it is replaced each time (a force push of that branch only;
 * `main` is never touched). Pushing is the maintainer's call (CLAUDE.md): run this when asked.
 *
 *   npm run deploy:pages            (build + publish)
 *   npm run deploy:pages -- --no-build
 */
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** git with an argument list (no shell between us and it). */
const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'inherit' });
const gitOut = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

if (!process.argv.includes('--no-build')) execSync('npm run build', { stdio: 'inherit' });
const remote = gitOut(['remote', 'get-url', 'origin']);
const sha = gitOut(['rev-parse', '--short', 'HEAD']);
const dir = mkdtempSync(join(tmpdir(), 'ledger-pages-'));
try {
  cpSync('dist', dir, { recursive: true });
  // Served as is: no Jekyll pass over the files.
  writeFileSync(join(dir, '.nojekyll'), '');
  git(['init', '-q', '-b', 'gh-pages'], dir);
  git(['add', '-A'], dir);
  git(['-c', `user.name=${gitOut(['config', 'user.name'])}`, '-c', `user.email=${gitOut(['config', 'user.email'])}`, 'commit', '-q', '-m', `Build of ${sha}`], dir);
  // gh's token, without a password prompt (plain https git would wait for one).
  git(['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', '-q', '--force', remote, 'gh-pages'], dir);
  console.log(`Published build of ${sha} to gh-pages: https://almogb45.github.io/MysteryGame/ (live in a minute or two)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
