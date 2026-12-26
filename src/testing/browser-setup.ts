// Runs in every browser test page. The page may end only once its workers have loaded, else
// WebKit's network process can crash (docs/dev/workflow/TESTING.md).
import { afterAll } from "vitest";
import { trackLoadingWorkers, workersLoaded } from "./loading-workers";

trackLoadingWorkers();
afterAll(workersLoaded);
