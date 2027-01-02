import { readFile } from "node:fs/promises";

export async function readLocalCore(version) {
  const path = process.env.DEMO_MIHOMO_GZ ||
    new URL(`../.cache/mihomo-linux-arm64-${version}.gz`, import.meta.url);
  try {
    return await readFile(path);
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}
