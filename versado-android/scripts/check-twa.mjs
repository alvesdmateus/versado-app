// Checks that app/build.gradle still agrees with twa-manifest.json and Google Play's rules.
// Run it after `bubblewrap update` and before building a bundle by hand:
//
//   node scripts/check-twa.mjs          report problems, exit 1 if there are any
//   node scripts/check-twa.mjs --fix    also restore the signing line and the checksum

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MIN_TARGET_SDK = 36;
const SIGNING_LINE = 'apply from: "${rootDir}/signing.gradle"';
const COLORS = [
  "themeColor",
  "themeColorDark",
  "navigationColor",
  "navigationColorDark",
  "navigationDividerColor",
  "navigationDividerColorDark",
  "backgroundColor",
];

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const read = (file) => readFileSync(path(file), "utf8");
const fix = process.argv.includes("--fix");
const problems = [];

const manifestText = read("twa-manifest.json");
const manifest = JSON.parse(manifestText);
let gradle = read("app/build.gradle");

if (fix && !gradle.includes(SIGNING_LINE)) {
  gradle = `${gradle.trimEnd()}\n\n${SIGNING_LINE}\n`;
  writeFileSync(path("app/build.gradle"), gradle);
  console.log("Restored the signing line in app/build.gradle");
}

// Bubblewrap stores the SHA-1 of the manifest and offers to regenerate when it differs.
const checksum = createHash("sha1").update(manifestText).digest("hex");
if (fix && read("manifest-checksum.txt").trim() !== checksum) {
  writeFileSync(path("manifest-checksum.txt"), checksum);
  console.log("Updated manifest-checksum.txt");
}

const inGradle = (pattern) => gradle.match(pattern)?.[1];
const expectEqual = (name, gradleValue, manifestValue) => {
  if (gradleValue !== String(manifestValue)) {
    problems.push(`${name}: build.gradle has ${gradleValue}, twa-manifest.json has ${manifestValue}`);
  }
};

const target = Number(inGradle(/targetSdkVersion (\d+)/));
if (!(target >= MIN_TARGET_SDK)) {
  problems.push(`targetSdkVersion is ${target}, Google Play needs ${MIN_TARGET_SDK} (use Bubblewrap 1.25.0 or later)`);
}

expectEqual("minSdkVersion", inGradle(/minSdkVersion (\d+)/), manifest.minSdkVersion);
expectEqual("versionCode", inGradle(/versionCode (\d+)/), manifest.appVersionCode);
expectEqual("versionName", inGradle(/versionName "([^"]*)"/), manifest.appVersionName);
for (const color of COLORS) {
  expectEqual(color, inGradle(new RegExp(`\\b${color}: '([^']*)'`)), manifest[color]);
}

// Same formula as .github/workflows/release.yml.
const [major, minor, patch] = manifest.appVersionName.split(".").map(Number);
const expectedCode = major * 10000 + minor * 100 + patch;
if (manifest.appVersionCode !== expectedCode) {
  problems.push(`appVersionCode is ${manifest.appVersionCode}, ${manifest.appVersionName} needs ${expectedCode}`);
}

if (!gradle.includes(SIGNING_LINE)) {
  problems.push("app/build.gradle no longer applies signing.gradle (run with --fix)");
}
if (read("manifest-checksum.txt").trim() !== checksum) {
  problems.push("manifest-checksum.txt is stale (run with --fix)");
}

if (problems.length > 0) {
  console.error(problems.map((problem) => `- ${problem}`).join("\n"));
  process.exit(1);
}
console.log(`OK: target ${target}, version ${manifest.appVersionName} (${manifest.appVersionCode})`);
