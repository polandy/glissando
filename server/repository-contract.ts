import { describe } from "vitest";
import type { LibraryRepository } from "./library-repository";
import { describeFocusContract } from "./repository-contract-focus";
import { describeLinkCopiesContract } from "./repository-contract-link-copies";
import { describeMusicContract } from "./repository-contract-music";
import { describePicturesContract } from "./repository-contract-pictures";
import { describeSlideshowsContract } from "./repository-contract-slideshows";

/** The behaviour every `LibraryRepository` adapter shares; each adapter's test runs it. */
export function describeLibraryRepositoryContract(
  adapter: string,
  createRepository: () => LibraryRepository,
): void {
  describe(`${adapter} LibraryRepository contract`, () => {
    describeSlideshowsContract(createRepository);
    describeMusicContract(createRepository);
    describeFocusContract(createRepository);
    describePicturesContract(createRepository);
    describeLinkCopiesContract(createRepository);
  });
}
