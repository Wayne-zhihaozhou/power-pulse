const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

// This file lives in ./config; Metro must resolve the project root (mobile-app)
// so it can find node_modules and Babel's config.
const projectRoot = path.resolve(__dirname, '..');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);
