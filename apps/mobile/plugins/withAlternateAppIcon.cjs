"use strict";

// RainCode: adds a second home screen icon that Settings › Appearance can switch to.
// actool writes CFBundleAlternateIcons from ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES.

const fs = require("fs");
const path = require("path");
const { withDangerousMod, withXcodeProject } = require("expo/config-plugins");

const CONTENTS = JSON.stringify(
  {
    images: [{ filename: "icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
    info: { author: "expo", version: 1 },
  },
  null,
  2,
);

module.exports = function withAlternateAppIcon(config, { name, image }) {
  config = withDangerousMod(config, [
    "ios",
    (cfg) => {
      const { projectRoot, platformProjectRoot, projectName } = cfg.modRequest;
      const setDir = path.join(
        platformProjectRoot,
        projectName,
        "Images.xcassets",
        `${name}.appiconset`,
      );
      fs.mkdirSync(setDir, { recursive: true });
      fs.writeFileSync(path.join(setDir, "Contents.json"), CONTENTS + "\n");
      fs.copyFileSync(path.join(projectRoot, image), path.join(setDir, "icon.png"));
      return cfg;
    },
  ]);
  return withXcodeProject(config, (cfg) => {
    const bundleId = cfg.ios?.bundleIdentifier;
    const configs = cfg.modResults.pbxXCBuildConfigurationSection();
    for (const entry of Object.values(configs)) {
      const settings = entry?.buildSettings;
      if (
        !settings ||
        String(settings.PRODUCT_BUNDLE_IDENTIFIER).replaceAll('"', "") !== bundleId
      ) {
        continue;
      }
      settings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = name;
      settings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = "YES";
    }
    return cfg;
  });
};
