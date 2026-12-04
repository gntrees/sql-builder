// The oracle's test surface: node:test plus the handful of the assertion style the cases already use
// the existing cases use. Keeps the cases unchanged without adding vitest.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

export { after, before, describe, test };

type Matchers = {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toHaveLength(expected: number): void;
  toThrow(): void;
};

export function expect(actual: unknown): Matchers {
  return {
    toBe(expected) {
      assert.strictEqual(actual, expected);
    },
    toEqual(expected) {
      assert.deepStrictEqual(actual, expected);
    },
    toHaveLength(expected) {
      assert.strictEqual((actual as { length: number }).length, expected);
    },
    toThrow() {
      assert.throws(actual as () => unknown);
    },
  };
}
