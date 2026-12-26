import { createMemoryRepository } from "./memory-repository";
import { describeLibraryRepositoryContract } from "./repository-contract";
import { OPENS_RECORDED_SINCE } from "./repository-contract-fixtures";

describeLibraryRepositoryContract("in-memory", () => createMemoryRepository(OPENS_RECORDED_SINCE));
