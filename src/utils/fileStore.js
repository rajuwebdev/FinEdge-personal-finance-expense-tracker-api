const fs = require("fs/promises");
const path = require("path");

const ApiError = require("./ApiError");

// One promise queue per data file. This serializes read-modify-write
// operations inside a single Node.js process, preventing two requests from
// both reading the same array and then overwriting each other's changes.
//
// It does NOT protect against multiple Node.js processes writing to the same
// JSON file at the same time. That is one reason JSON files are only suitable
// for local development and small learning projects.
const fileQueues = new Map();

const readCollection = async (filePath) => {
  let rawData;

  try {
    rawData = await fs.readFile(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      // A missing file is treated as an empty collection.
      // It will be created when data is first written.
      return [];
    }

    console.error(`Could not read data file ${filePath}:`, error.message);
    throw ApiError.internal("Unable to read application data");
  }

  if (!rawData.trim()) {
    console.error(`Data file is empty: ${filePath}`);
    throw ApiError.internal("Stored data is empty or corrupted");
  }

  let data;

  try {
    data = JSON.parse(rawData);
  } catch (error) {
    // Never silently replace invalid data with an empty array: that would
    // destroy the user's existing records. Fail safely instead.
    console.error(`Invalid JSON in data file ${filePath}:`, error.message);
    throw ApiError.internal("Stored data is corrupted");
  }

  if (!Array.isArray(data)) {
    console.error(`Data file does not contain an array: ${filePath}`);
    throw ApiError.internal("Stored data has an invalid format");
  }

  return data;
};

const writeCollection = async (filePath, data) => {
  const directory = path.dirname(filePath);
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

  try {
    await fs.mkdir(directory, { recursive: true });

    // Write to a temporary file first, then rename it over the real file.
    // Rename is atomic on the same filesystem, reducing the chance of a
    // half-written JSON file if the process crashes during a write.
    await fs.writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    // Best effort cleanup; ignore failures because the original error matters.
    try {
      await fs.unlink(temporaryPath);
    } catch (cleanupError) {
      // The temporary file may not exist; nothing useful to do here.
    }

    console.error(`Could not write data file ${filePath}:`, error.message);
    throw ApiError.internal("Unable to save application data");
  }
};

const runExclusive = (filePath, task) => {
  const previousTask = fileQueues.get(filePath) || Promise.resolve();

  // Wait for the previous operation on this file, even if it failed.
  const currentTask = previousTask.catch(() => undefined).then(task);

  fileQueues.set(filePath, currentTask);

  const cleanup = () => {
    if (fileQueues.get(filePath) === currentTask) {
      fileQueues.delete(filePath);
    }
  };

  // Handle both success and failure so we never create an unhandled rejection.
  currentTask.then(cleanup, cleanup);

  return currentTask;
};

/**
 * Read a JSON array, run a mutation function, then write the result.
 *
 * The mutation function receives the array and can push, update, or remove
 * records. If it throws, nothing is written. This pattern avoids accidentally
 * overwriting records that were read before the mutation.
 */
const updateCollection = (filePath, mutate) => {
  return runExclusive(filePath, async () => {
    const data = await readCollection(filePath);
    const result = await mutate(data);
    await writeCollection(filePath, data);
    return result;
  });
};

module.exports = {
  readCollection,
  writeCollection,
  updateCollection,
};
