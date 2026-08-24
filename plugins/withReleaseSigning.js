const { withAppBuildGradle } = require('@expo/config-plugins');

/**
 * Adds an opt-in release signing config to the Android app.
 *
 * The Expo template signs release builds with the bundled `debug.keystore`, so
 * `./gradlew assembleRelease` produces an APK that cannot be distributed. This
 * plugin declares a `release` signing config fed from Gradle properties or the
 * environment, and points the release build type at it only when a keystore is
 * actually configured — with none set, behaviour is identical to the template.
 *
 * EAS Build is unaffected: it appends
 * `eas-build-inject-android-credentials.gradle` at the end of build.gradle,
 * which re-declares `signingConfigs.release` from its own managed keystore and
 * therefore wins over anything written here.
 *
 * Runs as a config plugin rather than a hand edit so it survives `expo prebuild`.
 */

const MARKER = 'qrpass:release-signing';

const DECLARATIONS = `
// ${MARKER} — see plugins/withReleaseSigning.js
// Set these in ~/.gradle/gradle.properties or the environment to sign a local
// release build with your own keystore. Without them the release build falls
// back to the debug keystore, which must never be distributed.
def releaseStoreFile = findProperty('QRPASS_UPLOAD_STORE_FILE') ?: System.getenv('QRPASS_UPLOAD_STORE_FILE')
def releaseStorePassword = findProperty('QRPASS_UPLOAD_STORE_PASSWORD') ?: System.getenv('QRPASS_UPLOAD_STORE_PASSWORD')
def releaseKeyAlias = findProperty('QRPASS_UPLOAD_KEY_ALIAS') ?: System.getenv('QRPASS_UPLOAD_KEY_ALIAS')
def releaseKeyPassword = findProperty('QRPASS_UPLOAD_KEY_PASSWORD') ?: System.getenv('QRPASS_UPLOAD_KEY_PASSWORD')
def hasReleaseKeystore = releaseStoreFile != null && !releaseStoreFile.toString().isEmpty()

android {`;

const SIGNING_CONFIG_ANCHOR = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }`;

const SIGNING_CONFIG_REPLACEMENT = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            if (hasReleaseKeystore) {
                storeFile file(releaseStoreFile)
                storePassword releaseStorePassword
                keyAlias releaseKeyAlias
                keyPassword releaseKeyPassword
            }
        }
    }`;

const BUILD_TYPE_ANCHOR = `            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug`;

const BUILD_TYPE_REPLACEMENT = `            // Your own keystore when QRPASS_UPLOAD_STORE_FILE is set, otherwise the
            // debug keystore — fine for testing, never for a build you hand out.
            signingConfig(hasReleaseKeystore ? signingConfigs.release : signingConfigs.debug)`;

const replaceOnce = (contents, anchor, replacement, what) => {
  const occurrences = contents.split(anchor).length - 1;
  if (occurrences !== 1) {
    throw new Error(
      `withReleaseSigning: expected exactly one ${what} anchor in android/app/build.gradle, found ${occurrences}. ` +
        'The Expo template changed — update plugins/withReleaseSigning.js to match.',
    );
  }
  return contents.replace(anchor, replacement);
};

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      throw new Error('withReleaseSigning: only the Groovy build.gradle is supported.');
    }

    let contents = modConfig.modResults.contents;
    if (contents.includes(MARKER)) return modConfig;

    contents = replaceOnce(contents, '\nandroid {', DECLARATIONS, 'android block');
    contents = replaceOnce(contents, SIGNING_CONFIG_ANCHOR, SIGNING_CONFIG_REPLACEMENT, 'signingConfigs');
    contents = replaceOnce(contents, BUILD_TYPE_ANCHOR, BUILD_TYPE_REPLACEMENT, 'release build type');

    modConfig.modResults.contents = contents;
    return modConfig;
  });
};
