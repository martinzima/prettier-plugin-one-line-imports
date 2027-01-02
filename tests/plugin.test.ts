import { describe, it, expect } from "vitest";
import prettier from "prettier";
import plugin from "../src/index.js";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

describe("prettier-plugin-one-line-imports", () => {
  const format = async (code: string) =>
    prettier.format(code, {
      parser: "typescript",
      plugins: [plugin],
      printWidth: 80,
    });

  it("should keep single import on one line", async () => {
    const input = `import { something } from "some-package";`;
    const expected = `import { something } from "some-package";\n`;

    expect(await format(input)).toBe(expected);
  });

  it("should convert multi-line import to single line", async () => {
    const input = `import {
  something,
  anotherThing,
  thirdThing
} from "some-package";`;

    const expected = `import { something, anotherThing, thirdThing } from "some-package";\n`;

    expect(await format(input)).toBe(expected);
  });

  it("omits the trailing comma when a long import is flattened", async () => {
    const input = 'import { createUser, updateUser, deleteUser, getUserById } from "@/api/users";';
    const result = await prettier.format(input, {
      parser: "typescript",
      plugins: [plugin],
      printWidth: 40,
      trailingComma: "all",
    });

    expect(result).toBe(input + "\n");
  });

  it.each([
    ["short", "import {a, b} from \"pkg\";"],
    ["long", "import {createUser, updateUser, deleteUser, getUserById} from \"@/api/users\";"],
    ["default and named", "import api, {createUser, updateUser, deleteUser} from \"@/api/users\";"],
    ["type", "import type {CreateUser, UpdateUser, DeleteUser} from \"@/api/users\";"],
  ])("respects bracketSpacing: false for %s imports (issue #7)", async (_name, expected) => {
    const input = expected.replace("{", "{\n  ").replace("}", ",\n}");
    const result = await prettier.format(input, {
      parser: "typescript",
      plugins: [plugin],
      printWidth: 40,
      bracketSpacing: false,
    });

    expect(result).toBe(expected + "\n");
  });

  it.each([
    ["only a line comment in braces", 'import {\n  // a,\n} from "pkg";'],
    ["only a block comment in braces", 'import {\n  /* a */\n} from "pkg";'],
    ["a comment before a side-effect source", 'import // why\n  "pkg";'],
    ["a multi-line comment before the source", 'import { a } from /*\n * why\n */ "pkg";'],
    ["a comment before an attribute", 'import a from "pkg" with {\n  // why\n  type: "json" };'],
    ["a comment before an attribute value", 'import a from "pkg" with { type:\n  // why\n  "json" };'],
  ])("leaves imports with %s to Prettier", async (_name, input) => {
    const formatWithoutPlugin = (code: string) => prettier.format(code, { parser: "typescript" });
    const expected = await formatWithoutPlugin(input);
    const result = await format(input);

    expect(result).toBe(expected);
    expect(await format(result)).toBe(await formatWithoutPlugin(expected));
  });

  it("should flatten imports with comments only around them", async () => {
    const input = `// before
import {
  createUser,
  updateUser,
  deleteUser,
  getUserById,
  getUserByEmail
} from "@/api/users"; // after`;

    const expected = `// before
import { createUser, updateUser, deleteUser, getUserById, getUserByEmail } from "@/api/users"; // after\n`;

    expect(await format(input)).toBe(expected);
  });

  it("should handle default imports", async () => {
    const input = `import defaultExport,
{
  namedExport1,
  namedExport2
} from "some-package";`;

    const expected = `import defaultExport, { namedExport1, namedExport2 } from "some-package";\n`;

    expect(await format(input)).toBe(expected);
  });

  it("should handle type imports", async () => {
    const input = `import type {
  SomeType,
  AnotherType
} from "types-package";`;

    const expected = `import type { SomeType, AnotherType } from "types-package";\n`;

    expect(await format(input)).toBe(expected);
  });

  it("should handle mixed type and value imports", async () => {
    const input = `import {
  valueExport,
  type TypeExport
} from "mixed-package";`;

    const expected = `import { valueExport, type TypeExport } from "mixed-package";\n`;

    expect(await format(input)).toBe(expected);
  });

  it("should handle multiple import statements", async () => {
    const input = `import { first } from "first-package";
import {
  second,
  third
} from "second-package";
import type { Fourth } from "third-package";`;

    const expected = `import { first } from "first-package";\nimport { second, third } from "second-package";\nimport type { Fourth } from "third-package";\n`;

    expect(await format(input)).toBe(expected);
  });

  it("should not affect non-import code", async () => {
    const input = `const someObject = {
  property1: "value1",
  property2: "value2"
};

function someFunction() {
  return "hello";
}`;

    const expected = `const someObject = {\n  property1: \"value1\",\n  property2: \"value2\",\n};\n\nfunction someFunction() {\n  return \"hello\";\n}\n`;

    expect(await format(input)).toBe(expected);
  });

  it("should handle files with inline comments in non-import code (issue #3)", async () => {
    const input = `export class TerminalRepo {
  constructor() {
    // nothing to see here
  }

  parseWWWAuthenticate(authHeader: string): void {
    // are you okay?
    return;
  }
}`;

    const expected = `export class TerminalRepo {\n  constructor() {\n    // nothing to see here\n  }\n\n  parseWWWAuthenticate(authHeader: string): void {\n    // are you okay?\n    return;\n  }\n}\n`;

    expect(await format(input)).toBe(expected);
  });
});