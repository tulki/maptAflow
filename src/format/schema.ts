/** JSON Schema validation of the container files (SPEC 12). */
import Ajv, { type ErrorObject, type ValidateFunction } from 'ajv';
import attachment from './schema/attachment.json';
import attachments from './schema/attachments.json';
import common from './schema/common.json';
import event from './schema/event.json';
import manifest from './schema/manifest.json';
import mark from './schema/mark.json';
import marks from './schema/marks.json';
import node from './schema/node.json';
import nodes from './schema/nodes.json';

export type SchemaName =
  'manifest' | 'nodes' | 'node' | 'marks' | 'mark' | 'attachments' | 'attachment' | 'event';

export interface SchemaError {
  /** JSON Pointer into the validated value. */
  path: string;
  message: string;
}

const SCHEMAS = { manifest, nodes, node, marks, mark, attachments, attachment, event };

let validators: Record<SchemaName, ValidateFunction> | undefined;

function compiled(): Record<SchemaName, ValidateFunction> {
  if (!validators) {
    // `strict: false`: the schemas use `if`/`then` without repeating `type`.
    const ajv = new Ajv({ allErrors: true, strict: false });
    ajv.addSchema(common);
    for (const schema of Object.values(SCHEMAS)) ajv.addSchema(schema);
    validators = Object.fromEntries(
      Object.entries(SCHEMAS).map(([name, schema]) => [name, ajv.getSchema(schema.$id)!]),
    ) as Record<SchemaName, ValidateFunction>;
  }
  return validators;
}

function toError(error: ErrorObject): SchemaError {
  return { path: error.instancePath || '/', message: error.message ?? 'invalid' };
}

/** Errors of `data` against the named schema; `[]` if valid. */
export function validateSchema(name: SchemaName, data: unknown): SchemaError[] {
  const validate = compiled()[name];
  if (validate(data)) return [];
  // `if`/`then` failures repeat the inner error; keep the inner one only.
  return (validate.errors ?? []).filter((e) => e.keyword !== 'if').map(toError);
}
