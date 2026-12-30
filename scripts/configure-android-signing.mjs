/**
 * Configures persistent Android release APK signing after `expo prebuild`.
 * Runs in GitHub Actions when ANDROID_KEYSTORE_BASE64 is configured in repo secrets.
 * Passwords are read from environment variables by Gradle and never written to disk.
 */
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';

const b64 = process.env.ANDROID_KEYSTORE_BASE64?.trim() ?? '';
if (!b64) {
  console.log('ANDROID_KEYSTORE_BASE64 not set — keeping default Expo debug signingConfig.');
  process.exit(0);
}

const required = ['ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
for (const key of required) {
  if (!process.env[key]?.trim()) {
    console.error(`Missing required signing env var: ${key}`);
    process.exit(1);
  }
}

const appDir = path.resolve(process.cwd(), 'android', 'app');
const keystorePath = path.join(appDir, 'cardiopulse-release.keystore');
const buildGradlePath = path.join(appDir, 'build.gradle');

if (!fs.existsSync(buildGradlePath)) {
  console.error(`Expected ${buildGradlePath} to exist after expo prebuild.`);
  process.exit(1);
}

const keystoreBytes = Buffer.from(b64.replace(/\s+/g, ''), 'base64');
if (keystoreBytes.length < 100) {
  console.error('Decoded ANDROID_KEYSTORE_BASE64 appears too small to be a valid keystore.');
  process.exit(1);
}
fs.writeFileSync(keystorePath, keystoreBytes);
console.log(`Wrote release keystore (${keystoreBytes.length} bytes) to ${keystorePath}`);

let gradle = fs.readFileSync(buildGradlePath, 'utf8');

if (!gradle.includes('signingConfigs.release')) {
  const signingBlockRegex = /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\}\s*)(\})/;
  if (!signingBlockRegex.test(gradle)) {
    console.error('Could not locate signingConfigs { debug { ... } } in android/app/build.gradle');
    process.exit(1);
  }
  const releaseConfig = `        release {
            storeFile file('cardiopulse-release.keystore')
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }
    `;
  gradle = gradle.replace(signingBlockRegex, `$1${releaseConfig}$2`);

  const releaseBuildTypeRegex = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/;
  if (!releaseBuildTypeRegex.test(gradle)) {
    console.error('Could not locate release signingConfig in android/app/build.gradle');
    process.exit(1);
  }
  gradle = gradle.replace(releaseBuildTypeRegex, '$1signingConfig signingConfigs.release');
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
  console.log('Patched android/app/build.gradle to use signingConfigs.release for release builds.');
} else {
  console.log('android/app/build.gradle already references signingConfigs.release.');
}
