// Runs in every browser test page. The page may end only once its workers have loaded, else
// WebKit's network process can crash (docs/dev/WORKFLOW.md, Testing).
import { afterAll } from "vitest";
import { trackLoadingWorkers, workersLoaded } from "./loading-workers";

trackLoadingWorkers();
afterAll(workersLoaded);
