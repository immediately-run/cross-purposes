import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '../src');

/** What a module imports from this project at run time; types are gone by then. */
function importsOf(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/^(?:import|export)\s+(?!type\b)([^;]*?)\s+from\s+'(\.[^']+)';/gm)]
    .filter(([, names]) => !/^\{\s*(type\s+\w+(\s+as\s+\w+)?\s*,?\s*)+\}$/.test(names))
    .map(([, , to]) => path.resolve(path.dirname(file), to))
    .filter((to) => /\.tsx?$/.test(to));
}

// Vite accepts modules that import each other in a circle; immediately.run refuses to start.
test('no module imports itself in a roundabout way', () => {
  const done = new Set<string>();
  const circles: string[] = [];
  const visit = (file: string, trail: string[]): void => {
    if (trail.includes(file)) {
      circles.push([...trail.slice(trail.indexOf(file)), file].map((f) => path.relative(root, f)).join(' > '));
      return;
    }
    if (done.has(file)) return;
    for (const next of importsOf(file)) visit(next, [...trail, file]);
    done.add(file);
  };
  visit(path.join(root, 'platform.tsx'), []);
  assert.ok(done.size > 50, `only ${done.size} modules found`);
  assert.deepEqual(circles, []);
});
