import { parseDocument } from 'yaml';
import { z } from 'zod';

export const catalogSchema = z.array(z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  title: z.string(),
  path: z.string(),
  label: z.string(),
}).strict()).min(1);

/** @param {string} source @param {string} name */
export function parseYaml(source, name) {
  const document = parseDocument(source, { version: '1.2', schema: 'core' });
  const problem = document.errors[0] ?? document.warnings[0];
  if (problem) throw new Error(`Invalid YAML in ${name}: ${problem.message}`, { cause: problem });
  return document;
}
