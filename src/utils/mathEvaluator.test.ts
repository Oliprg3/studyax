import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLiveTelemetry,
  evaluateBooleanExpression,
  evaluateExpression,
  evaluateNumericExpression,
} from './mathEvaluator';
import { DEMO_CHAPTER_PAYLOAD } from '../data/demoChapter';

test('evaluates arithmetic, Math functions, and operator precedence safely', () => {
  assert.equal(evaluateNumericExpression('2 + 3 * 4', {}), 14);
  assert.equal(evaluateNumericExpression('Math.min(Math.floor(7 / 2), 4)', {}), 3);
  assert.equal(evaluateNumericExpression('Math.pow(2, 3) + Math.sqrt(16)', {}), 12);
  assert.equal(evaluateNumericExpression('clamp(15, 0, 10)', {}), 10);
});

test('handles division by zero and invalid expressions without throwing', () => {
  assert.equal(evaluateNumericExpression('10 / 0', {}), 0);
  assert.equal(evaluateNumericExpression('unclosed(', {}, 42), 42);
  assert.equal(evaluateExpression('process.exit(1)', {}, 'safe'), 'safe');
});

test('evaluates stoichiometric demo scene expressions accurately at default and balanced states', () => {
  const defaultScope = { molesH2: 6, molesO2: 2 };
  const telemetryDefault = computeLiveTelemetry(
    DEMO_CHAPTER_PAYLOAD.sceneGraph,
    defaultScope
  );

  const h2oDefault = telemetryDefault.find((t) => t.id === 'h2o-yield');
  const limitDefault = telemetryDefault.find((t) => t.id === 'limiting-reagent');
  const excessH2Default = telemetryDefault.find((t) => t.id === 'excess-h2');

  assert.equal(h2oDefault?.value, '4');
  assert.equal(limitDefault?.value, 'O₂ (Oxygen)');
  assert.equal(excessH2Default?.value, '2');
  assert.equal(
    evaluateBooleanExpression('molesH2 > 2 * molesO2', defaultScope),
    true
  );

  const balancedScope = { molesH2: 6, molesO2: 3 };
  const telemetryBalanced = computeLiveTelemetry(
    DEMO_CHAPTER_PAYLOAD.sceneGraph,
    balancedScope
  );
  assert.equal(telemetryBalanced.find((t) => t.id === 'h2o-yield')?.value, '6');
  assert.equal(
    telemetryBalanced.find((t) => t.id === 'limiting-reagent')?.value,
    'Balanced (2:1)'
  );
  assert.equal(telemetryBalanced.find((t) => t.id === 'excess-h2')?.value, '0');
});
