import { CLIP_MEDIA_TYPE, ISO_8601_DATE_TIME, SONG_MEDIA_TYPE } from "./document-values";

/** Shared building blocks, so a bound or pattern is never written out twice. */
export interface JsonSchema {
  readonly $schema?: string;
  readonly title?: string;
  readonly description?: string;
  readonly type?: JsonSchemaType | readonly JsonSchemaType[];
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
  readonly pattern?: string;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly multipleOf?: number;
  readonly items?: JsonSchema;
  readonly minItems?: number;
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
  readonly not?: JsonSchema;
  readonly if?: JsonSchema;
  readonly then?: JsonSchema;
  readonly allOf?: readonly JsonSchema[];
  readonly anyOf?: readonly JsonSchema[];
}

export type JsonSchemaType =
  "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";

/** `readText`: a string that is not empty once trimmed. */
export const NON_EMPTY_STRING_SCHEMA: JsonSchema = { type: "string", pattern: "\\S" };

/** `readDateTime` also calls `Date.parse`, which a pattern cannot (stays reader-only). */
export const DATE_TIME_SCHEMA: JsonSchema = { type: "string", pattern: ISO_8601_DATE_TIME.source };

/** `readSongMediaType`'s shape. */
export const SONG_MEDIA_TYPE_SCHEMA: JsonSchema = {
  type: "string",
  pattern: SONG_MEDIA_TYPE.source,
};

/** `readClipMediaType`'s shape. */
export const CLIP_MEDIA_TYPE_SCHEMA: JsonSchema = {
  type: "string",
  pattern: CLIP_MEDIA_TYPE.source,
};

/** `isHexColour`'s shape: `#RRGGBB`, case-insensitive. */
export const HEX_COLOUR_SCHEMA: JsonSchema = { type: "string", pattern: "^#[0-9A-Fa-f]{6}$" };

/** `readPositiveInteger`: a whole, positive, safe-integer number. */
export const POSITIVE_SAFE_INTEGER_SCHEMA: JsonSchema = {
  type: "integer",
  minimum: 1,
  maximum: Number.MAX_SAFE_INTEGER,
};

/** Words split by single spaces, as `normalizeCaption` leaves whitespace. */
const SINGLE_SPACED_WORDS = "\\S+( \\S+)*";

/** The 80-grapheme limit counts user-perceived characters, which a pattern cannot (reader-only). */
export const CAPTION_SCHEMA: JsonSchema = {
  type: "string",
  pattern: `^${SINGLE_SPACED_WORDS}$`,
};

/** `checkCardText`: empty, or a caption (same reader-only limit). */
export const CARD_TEXT_SCHEMA: JsonSchema = {
  type: "string",
  pattern: `^(${SINGLE_SPACED_WORDS})?$`,
};
