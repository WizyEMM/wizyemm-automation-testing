// Allure config for the combined release check report (scripts/release-summary.js).
// Results are merged from several instances, and each result's parentSuite is its
// instance, so grouping by suite labels puts every instance at the top of the tree.
// Per-instance reports don't use this file and keep Allure's default grouping.
export default {
  name: "Release Check",
  plugins: {
    awesome: {
      options: {
        groupBy: ["parentSuite", "suite", "subSuite"],
      },
    },
  },
};
