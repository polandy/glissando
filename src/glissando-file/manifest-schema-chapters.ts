import { CAPTION_SCHEMA, type JsonSchema } from "./manifest-schema-values";

/** No "empty means automatic", so `CAPTION_SCHEMA`; index bounds and length are reader-only. */
export const CHAPTER_EDIT_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    pictureIndex: { type: "integer", minimum: 0 },
    title: CAPTION_SCHEMA,
    subtitle: CAPTION_SCHEMA,
    hidden: { const: true },
  },
  required: ["pictureIndex"],
  additionalProperties: false,
};

export const ADDED_CHAPTER_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    beforePictureIndex: { type: "integer", minimum: 0 },
    title: CAPTION_SCHEMA,
    subtitle: CAPTION_SCHEMA,
  },
  required: ["beforePictureIndex"],
  additionalProperties: false,
};
