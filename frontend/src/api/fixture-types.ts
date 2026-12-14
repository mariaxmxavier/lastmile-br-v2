// Shapes of the data emitted by scripts/load-fixtures.mjs.

export interface OperationFixture {
  operationId: string;
  service: string;
  method: "GET" | "POST";
  path: string;
  pathParams: string[];
  queryParams: string[];
  hasBody: boolean;
  /** Success status code from the contract (204 when the response has no body). */
  successStatus: number;
  /** Name of the default success example, or null when the success response has no example. */
  defaultExample: string | null;
  /** Named success examples keyed by example name. */
  examples: Record<string, unknown>;
  /** Named error examples (non-2xx responses) keyed by example name, with their contract status and body. */
  errorExamples: Record<string, { status: number; body: unknown }>;
}

export interface ExampleCase {
  /** Stable id: service.operationId.status.exampleName */
  id: string;
  service: string;
  /** JSON Schema of the response body. Refs resolve against contractComponents[service]. */
  schema: Record<string, unknown>;
  value: unknown;
}
