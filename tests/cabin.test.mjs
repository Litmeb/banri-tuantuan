import test from 'node:test';
import assert from 'node:assert/strict';
import { CabinPainter } from '../preview/cabin.js';

test('cabin retains animated effects using source-over and balanced state', () => {
  const painter = new CabinPainter();
  const frames = [];
  for (const time of [0, 1, 1000]) {
    let depth = 0;
    const commands = [];
    const context = {
      save() { depth++; },
      restore() { assert.ok(depth > 0); depth--; },
      set globalCompositeOperation(value) {
        assert.equal(value, 'source-over');
      },
      createRadialGradient() { return { addColorStop() {} }; },
      createLinearGradient() { return { addColorStop() {} }; }
    };
    for (const name of ['translate', 'scale', 'beginPath', 'ellipse', 'fill',
      'moveTo', 'bezierCurveTo', 'quadraticCurveTo', 'closePath']) {
      context[name] = (...args) => {
        assert.ok(args.every(Number.isFinite));
        commands.push([name, ...args]);
      };
    }
    painter.draw(context, 340, 310, time);
    assert.equal(depth, 0);
    assert.ok(commands.some(([name]) => name === 'bezierCurveTo'));
    assert.ok(commands.filter(([name]) => name === 'fill').length >= 20);
    frames.push(commands);
  }
  assert.notDeepEqual(frames[0], frames[1]);
});
