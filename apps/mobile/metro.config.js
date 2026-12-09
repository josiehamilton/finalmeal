// Metro for a pnpm workspace: https://docs.expo.dev/guides/monorepos/
const path = require('path');
// Sentry's wrapper of Expo's default config; it only adds debug ids so crash stack traces map back.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getSentryExpoConfig(projectRoot);

// Watch the workspace packages (@finalmeal/api, @finalmeal/ui-tokens) as well as the app.
config.watchFolders = [workspaceRoot];
// Resolve from the app's node_modules first, then the hoisted root node_modules.
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
