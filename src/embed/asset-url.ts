/** Where the host serves one of the package's files (ADR-0066). */
export function embedAssetUrl(fileName: string, assetBaseUrl: string): string {
  // Without the slash, URL would drop the base's last folder.
  if (!URL.canParse(assetBaseUrl) || !assetBaseUrl.endsWith("/")) {
    throw new Error(`assetBaseUrl is "${assetBaseUrl}"; give an absolute URL that ends in "/"`);
  }
  return new URL(fileName, assetBaseUrl).href;
}
