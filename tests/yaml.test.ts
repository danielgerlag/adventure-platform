import { describe, expect, it } from 'vitest';
import { catalogSchema, parseYaml } from '../src/content.js';

const read = (source: string): unknown => parseYaml(source, 'fixture.yaml').toJS();

describe('YAML authoring boundary', () => {
  it('preserves YAML 1.2 strings, booleans, numbers, and the rule key on', () => {
    expect(read(`
on: { verb: interact, target: gate }
enabled: true
disabled: false
label: on
answer: yes
date: 2026-10-25
count: 42
quoted: "false"
color: "#80c0ff"
`)).toEqual({
      on: { verb: 'interact', target: 'gate' },
      enabled: true, disabled: false, label: 'on', answer: 'yes',
      date: '2026-10-25', count: 42, quoted: 'false', color: '#80c0ff',
    });
  });

  it('supports comments, folded narration, literal lines, and bounded aliases', () => {
    expect(read(`
# A comment is not story text.
folded: >-
  One sentence
  across two lines.
literal: |-
  First line.
  Second line.
spawn: &arrival { x: 80, y: 175 }
approach: *arrival
`)).toEqual({
      folded: 'One sentence across two lines.',
      literal: 'First line.\nSecond line.',
      spawn: { x: 80, y: 175 }, approach: { x: 80, y: 175 },
    });
  });

  it.each([
    ['duplicate keys', 'title: First\ntitle: Second'],
    ['tab indentation', 'state:\n\tpower: true'],
    ['invalid syntax', 'scenes: ['],
    ['multiple documents', 'title: First\n---\ntitle: Second'],
    ['unsupported tags', 'value: !script run'],
  ])('rejects %s with source and line information', (_, source) => {
    expect(() => read(source)).toThrow(/Invalid YAML in fixture.yaml:.*[\s\S]*line \d+, column \d+/);
  });

  it('rejects excessive alias expansion', () => {
    const source = 'shared: &value [1, 2, 3]\ncopies: [' + Array(101).fill('*value').join(', ') + ']';
    expect(() => read(source)).toThrow(/Excessive alias count/);
  });

  it('validates the catalog after parsing YAML', () => {
    expect(catalogSchema.parse(read(`
- id: my-world
  title: My World
  path: games/my-world/game.yaml
  label: A new adventure
`))).toEqual([{ id: 'my-world', title: 'My World', path: 'games/my-world/game.yaml', label: 'A new adventure' }]);
    expect(() => catalogSchema.parse(read('[]'))).toThrow();
    expect(() => catalogSchema.parse(read('- id: my-world\n  typo: true'))).toThrow();
  });
});
