#!/usr/bin/env bash
# Checks that the iOS and Android projects take the app version from
# web/package.json and the build number from the build (docs/mobile.md#versions):
#
#   iOS      every MARKETING_VERSION equals package.json's version (synced by
#            `npm version`), every CURRENT_PROJECT_VERSION is 1 (CI overrides it)
#   Android  versionName reads package.json, versionCode reads -PversionCode
#
# Run from anywhere in the repo. The Mobile workflow runs it.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
pbxproj="$root/web/ios/App/App.xcodeproj/project.pbxproj"
gradle="$root/web/android/app/build.gradle"
version=$(node -p "require('$root/web/package.json').version")
failed=0

fail() {
  echo "check-app-version: $*" >&2
  failed=1
}

if ! [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  fail "web/package.json version '$version' is not MAJOR.MINOR.PATCH"
fi

marketing=$(grep -E 'MARKETING_VERSION = ' "$pbxproj" | sed -E 's/.*= (.*);/\1/' | sort -u)
if [ "$marketing" != "$version" ]; then
  fail "iOS MARKETING_VERSION is '$(echo $marketing)', not $version: run 'node scripts/sync-app-version.mjs' in web/"
fi

build=$(grep -E 'CURRENT_PROJECT_VERSION = ' "$pbxproj" | sed -E 's/.*= (.*);/\1/' | sort -u)
if [ "$build" != 1 ]; then
  fail "iOS CURRENT_PROJECT_VERSION is '$(echo $build)', not 1: CI passes the build number"
fi

grep -qF "versionName webPackage.version" "$gradle" ||
  fail "Android versionName does not read web/package.json"
grep -qF "versionCode((project.findProperty('versionCode') ?: '1').toInteger())" "$gradle" ||
  fail "Android versionCode does not read -PversionCode"

if [ "$failed" = 0 ]; then echo "App version $version: iOS and Android read it from web/package.json"; fi
exit "$failed"
