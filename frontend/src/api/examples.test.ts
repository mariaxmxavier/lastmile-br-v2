import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import { contractComponents, exampleCases } from "./contract-schemas.generated";

// Formats such as date-time and uri are documented in the contracts; they are not enforced here.
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });

describe("contract examples", () => {
  it("found named examples in the contracts", () => {
    expect(exampleCases.length).toBeGreaterThan(0);
  });

  it.each(exampleCases.map((example) => [example.id, example] as const))(
    "%s validates against its schema",
    (_id, example) => {
      // Refs such as #/components/schemas/Courier resolve against the service's components.
      const root = { ...example.schema, components: contractComponents[example.service] };
      const validate = ajv.compile(root);
      const valid = validate(example.value);
      expect(validate.errors ?? []).toEqual([]);
      expect(valid).toBe(true);
    },
  );
});
