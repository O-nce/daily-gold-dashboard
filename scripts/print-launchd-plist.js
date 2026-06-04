#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nodePath = process.execPath;
const updateScript = path.join(projectRoot, 'scripts', 'update-prices.js');
const hour = Number(process.env.UPDATE_HOUR || 9);
const minute = Number(process.env.UPDATE_MINUTE || 5);

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function createLaunchdPlist({
  label = 'local.daily-gold-dashboard.update',
  node = nodePath,
  script = updateScript,
  workingDirectory = projectRoot,
  startHour = hour,
  startMinute = minute
} = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${escapeXml(label)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${escapeXml(node)}</string>
    <string>${escapeXml(script)}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${escapeXml(workingDirectory)}</string>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>${startHour}</integer>
    <key>Minute</key>
    <integer>${startMinute}</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>${escapeXml(path.join(projectRoot, 'logs', 'daily-update.log'))}</string>
  <key>StandardErrorPath</key>
  <string>${escapeXml(path.join(projectRoot, 'logs', 'daily-update-error.log'))}</string>
</dict>
</plist>`;
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  console.log(createLaunchdPlist());
}
