import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import importX from "eslint-plugin-import-x";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/build/**",
      "**/build-export/**",
      "e2e/export/**",
      "e2e/hostile-export/**",
      "e2e/export-*/**",
      "e2e/results/**",
      "**/coverage/**",
      "**/.react-router/**",
      "**/.astro/**",
      "backends/supabase/supabase/functions/**",
      ".claude/**",
      "docs/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: { allowDefaultProject: ["*.js"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { "react-hooks": reactHooks, "jsx-a11y": jsxA11y, "import-x": importX },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "import-x/no-extraneous-dependencies": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      eqeqeq: "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      // Raw HTML is never written: React escapes text, and a prop is never markup (frontend-security).
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXAttribute[name.name='dangerouslySetInnerHTML'], Property[key.name='dangerouslySetInnerHTML']",
          message: "Do not render raw HTML: show text and let React escape it.",
        },
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name=/^(innerHTML|outerHTML)$/]",
          message: "Do not assign HTML to an element: build it with the DOM or JSX.",
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: "Do not insert HTML into the page.",
        },
        {
          selector:
            "CallExpression[callee.object.name='document'][callee.property.name=/^write(ln)?$/]",
          message: "Do not write HTML into the page.",
        },
      ],
    },
  },
  {
    // sanitizeSvg's tests feed it hostile markup on purpose; they never render it.
    files: ["packages/sdk/src/svg.test.ts"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    // packages/* must never import from apps/* (CLAUDE.md)
    files: ["packages/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["**/apps/**", "@site-builder/studio*", "@site-builder/site*"] },
      ],
    },
  },
  { files: ["**/*.js"], extends: [tseslint.configs.disableTypeChecked] },
  prettier,
);
