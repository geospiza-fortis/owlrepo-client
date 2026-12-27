/** What an assistant or a script can put into a tool, as JSON Schema. */
export interface Field {
  type: "string" | "integer";
  description: string;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  format?: "date";
  enum?: string[];
}

export interface InputSchema {
  type: "object";
  properties: Record<string, Field>;
  required?: string[];
  additionalProperties: false;
}

/** An error that tells an assistant or a script what to do differently. */
export class ToolError extends Error {
  constructor(
    public status: number,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const isDate = (text: string) =>
  text.length === 10 && !Number.isNaN(Date.parse(`${text}T00:00Z`));

/** What a value has to be, if it is not. */
function getProblem(value: unknown, field: Field): string | undefined {
  if (field.type === "integer") {
    const { minimum = 0, maximum = Number.MAX_SAFE_INTEGER } = field;
    return Number.isInteger(value) &&
      Number(value) >= minimum &&
      Number(value) <= maximum
      ? undefined
      : `a whole number from ${minimum} to ${maximum}`;
  }
  if (typeof value !== "string") return "a text";
  if (field.maxLength && value.length > field.maxLength)
    return `a text of at most ${field.maxLength} characters`;
  if (field.enum && !field.enum.includes(value))
    return `one of ${field.enum.join(", ")}`;
  if (field.format && !isDate(value)) return "a date like 2026-01-31";
}

/**
 * Check an input, and name what is wrong. A number can be a text, because
 * addresses only have texts and assistants mix them up.
 */
export function checkInput(input: unknown, schema: InputSchema) {
  const { properties, required = [] } = schema;
  const given = Object.entries(Object(input) as object).filter(
    ([, value]) => value != null && value !== "",
  );
  const checked: Record<string, unknown> = {};
  for (const [name, text] of given) {
    if (!Object.hasOwn(properties, name))
      throw new ToolError(
        400,
        `There is no parameter "${name.slice(0, 50)}". There are: ${Object.keys(properties).join(", ")}`,
      );
    const isTextNumber =
      properties[name].type === "integer" && typeof text === "string";
    const value = isTextNumber ? Number(text) : text;
    const problem = getProblem(value, properties[name]);
    if (problem) throw new ToolError(400, `"${name}" must be ${problem}`);
    checked[name] = value;
  }
  const missing = required.find((name) => !(name in checked));
  if (missing) throw new ToolError(400, `"${missing}" is missing`);
  return checked;
}

/**
 * Count calls, and refuse them if there were too many. This is only in memory:
 * each instance counts for itself, and starts again after a restart.
 */
export function createLimit(max: number, milliseconds: number) {
  let times: number[] = [];
  return () => {
    times = times.filter((time) => time > Date.now() - milliseconds);
    if (times.length >= max) return false;
    times.push(Date.now());
    return true;
  };
}

/** For all calls of assistants and scripts together. */
export const takeCall = createLimit(120, 60_000);
