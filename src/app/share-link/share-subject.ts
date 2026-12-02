/** What the sheet's summary line names of the slideshow. */
export interface ShareSubject {
  readonly title: string;
  readonly pictureCount: number;
  readonly durationSeconds: number;
  readonly durationApproximate?: boolean | undefined;
  readonly hasMusic: boolean;
}
