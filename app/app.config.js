// GitHub Pages serves the web build under /<repo>/, so the base URL comes from the deploy job.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL ?? '' },
});
