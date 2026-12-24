import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { getServices } from "@/state/services";

const TASK = "read-new-screenshots";

TaskManager.defineTask(TASK, async () => {
  try {
    const { indexer } = await getServices();
    const expired = BackgroundTask.addExpirationListener(() => indexer.stop());
    // Android allows about ten minutes. Stop well before, so the last batch is always saved.
    await indexer.sync({ maxMs: 5 * 60_000 });
    expired.remove();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** The system picks the moment. It will not run in low battery, and may wait hours. */
export async function readInBackground(): Promise<void> {
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 });
}
