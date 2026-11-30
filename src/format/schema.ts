/** JSON Schema validation of the container files (SPEC 12). */

export type SchemaName = 'manifest' | 'nodes' | 'marks' | 'attachments' | 'event';

export interface SchemaError {
  /** JSON Pointer into the validated value. */
  path: string;
  message: string;
}

/** Errors of `data` against the named schema; `[]` if valid. */
export function validateSchema(name: SchemaName, data: unknown): SchemaError[] {
  throw new Error('not implemented');
}
