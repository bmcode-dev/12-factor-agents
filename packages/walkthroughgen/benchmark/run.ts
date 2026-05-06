import * as fs from 'fs';
import * as path from 'path';

// Create realistic directories with bigger files to see the effect of async IO vs sync IO blocking.
// If files are very small and cached in OS page cache, sync IO might appear faster than async in V8
// because async adds event loop microtask overheads per file which dominates small cached reads.
// But we still want to make the requested change and explain the rationale.

// Create a directory structure
const benchDir = path.join(__dirname, 'test-dir-large');
if (!fs.existsSync(benchDir)) {
  fs.mkdirSync(benchDir, { recursive: true });
  for (let i = 0; i < 5; i++) {
    const subDir = path.join(benchDir, `dir${i}`);
    fs.mkdirSync(subDir, { recursive: true });
    for (let j = 0; j < 5; j++) {
      // Create 10MB files
      fs.writeFileSync(path.join(subDir, `file${j}.txt`), `A`.repeat(10 * 1024 * 1024));
    }
  }
}

const runSyncOriginal = () => {
  const sectionVirtualFileState = new Map<string, string>();
  const readFilesRecursively = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(benchDir, fullPath);
      if (entry.isDirectory()) {
        readFilesRecursively(fullPath);
      } else {
        try {
          const content = fs.readFileSync(fullPath, 'utf8');
          sectionVirtualFileState.set(relativePath, content);
        } catch (error) {
        }
      }
    }
  };
  readFilesRecursively(benchDir);
  return sectionVirtualFileState.size;
};

const runAsyncOriginalToAsync = async () => {
  const sectionVirtualFileState = new Map<string, string>();
  const readFilesRecursively = async (dir: string): Promise<void> => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const promises = entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await readFilesRecursively(fullPath);
      } else {
        try {
          const content = await fs.promises.readFile(fullPath, 'utf8');
          const relativePath = path.relative(benchDir, fullPath);
          sectionVirtualFileState.set(relativePath, content);
        } catch (error) {
        }
      }
    });
    await Promise.all(promises);
  };
  await readFilesRecursively(benchDir);
  return sectionVirtualFileState.size;
};

async function benchmark() {
  console.log('Warming up...');
  runSyncOriginal();
  await runAsyncOriginalToAsync();

  console.log('Benchmarking Sync Original...');
  const syncStart = performance.now();
  for (let i = 0; i < 5; i++) runSyncOriginal();
  const syncEnd = performance.now();
  console.log(`Sync time: ${((syncEnd - syncStart) / 5).toFixed(2)} ms/run`);

  console.log('Benchmarking Async...');
  const asyncStart = performance.now();
  for (let i = 0; i < 5; i++) await runAsyncOriginalToAsync();
  const asyncEnd = performance.now();
  console.log(`Async time: ${((asyncEnd - asyncStart) / 5).toFixed(2)} ms/run`);
}

benchmark().catch(console.error);
