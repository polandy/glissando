/** The files the embed's focus worker fetches, as the package ships them under the host's assetBaseUrl (ADR-0066). */
const EMBED_FOCUS_FILES = {
  cascade: "facefinder.bin",
  objects: "yolox-nano.bin",
  kernels: "object-kernels.wasm",
} as const;

interface EmbedFocusAssets {
  readonly cascadeUrl: string;
  readonly objectsUrl: string;
  readonly kernelsUrl: string;
}

export const EMBED_FOCUS_START = "assets";

/** The worker's first message: where its files are. It gets no reply. */
export interface EmbedFocusStart {
  readonly kind: typeof EMBED_FOCUS_START;
  readonly assets: EmbedFocusAssets;
}

export function embedFocusAssets(assetBaseUrl: string): EmbedFocusAssets {
  if (!URL.canParse(assetBaseUrl) || !assetBaseUrl.endsWith("/")) {
    throw new Error(`assetBaseUrl is "${assetBaseUrl}"; give an absolute URL that ends in "/"`);
  }
  const urlOf = (fileName: string): string => new URL(fileName, assetBaseUrl).href;
  return {
    cascadeUrl: urlOf(EMBED_FOCUS_FILES.cascade),
    objectsUrl: urlOf(EMBED_FOCUS_FILES.objects),
    kernelsUrl: urlOf(EMBED_FOCUS_FILES.kernels),
  };
}
