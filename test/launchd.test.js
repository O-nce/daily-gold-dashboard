import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createLaunchdPlist } from '../scripts/print-launchd-plist.js';

describe('createLaunchdPlist', () => {
  it('generates a daily launchd job for the update script', () => {
    const plist = createLaunchdPlist({
      node: '/usr/local/bin/node',
      script: '/Users/example/Daily Gold/scripts/update-prices.js',
      workingDirectory: '/Users/example/Daily Gold',
      startHour: 9,
      startMinute: 5
    });

    assert.match(plist, /local\.daily-gold-dashboard\.update/);
    assert.match(plist, /<integer>9<\/integer>/);
    assert.match(plist, /update-prices\.js/);
  });
});
