import { describe, expect, test } from 'vitest';
import { scenarioDefinitions } from './definitions';
import { SCENARIO_IDS } from './types';

describe('scenario registry', () => {
  test('contains all 12 scenarios with unique IDs', () => {
    const registeredIds = scenarioDefinitions.map((scenario) => scenario.id);
    const uniqueIds = new Set(registeredIds);

    expect(registeredIds).toHaveLength(12);
    expect(uniqueIds.size).toBe(12);
    expect([...uniqueIds].sort()).toEqual([...SCENARIO_IDS].sort());
  });

  test('all scenarios expose card and result test ids', () => {
    for (const scenario of scenarioDefinitions) {
      expect(scenario.cardTestId).toBeTruthy();
      expect(scenario.signButtonTestId).toBeTruthy();
      expect(scenario.resultTestId).toBeTruthy();
    }
  });
});
