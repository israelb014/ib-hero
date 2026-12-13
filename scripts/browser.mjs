import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
/** Chrome if installed (local + GitHub runners), else Playwright's bundled chromium path. */
export async function launch(extra = []) {
  const args = ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...extra];
  if (existsSync('/opt/pw-browsers/chromium')) return chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args });
  return chromium.launch({ channel: 'chrome', args });
}
