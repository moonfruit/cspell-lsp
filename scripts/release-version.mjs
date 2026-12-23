import { execFileSync } from 'node:child_process';
import pkg from '../package.json' with { type: 'json' };

function parseStable(version, name) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error(`${name} must be an exact stable version, got ${version}`);
  }
  return version.split('.').map(BigInt);
}

export function nextVersion(latest, cspell) {
  const [lastMajor, lastMinor, patch] = parseStable(latest, 'npm latest');
  const [major, minor] = parseStable(cspell, 'cspell-lib');
  if (major < lastMajor || (major === lastMajor && minor < lastMinor)) {
    throw new Error(`cspell-lib ${cspell} targets an older release line than npm latest ${latest}`);
  }
  const sameLine = major === lastMajor && minor === lastMinor;
  return `${major}.${minor}.${sameLine ? patch + 1n : 0n}`;
}

export function checkVersion(version, cspell) {
  const [major, minor] = parseStable(cspell, 'cspell-lib');
  const [serverMajor, serverMinor] = parseStable(version.split('-')[0], 'Server version');
  if (major !== serverMajor || minor !== serverMinor) {
    throw new Error(`Server ${version} must match cspell-lib ${cspell} on major.minor`);
  }
}

if (import.meta.main) {
  const cspell = pkg.dependencies['cspell-lib'];
  if (process.argv[2] === '--check') {
    checkVersion(pkg.version, cspell);
  } else {
    const latest = execFileSync('npm', [
      'view', `${pkg.name}@latest`, 'version', '--prefer-online', '--registry', pkg.publishConfig.registry,
    ], { encoding: 'utf8' }).trim();
    console.log(nextVersion(latest, cspell));
  }
}
