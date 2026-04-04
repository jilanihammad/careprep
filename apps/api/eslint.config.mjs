import { baseConfig } from "@careprep/config/eslint";
import noQueryRawPhi from "./src/eslint-rules/no-query-raw-phi.ts";

export default [
  ...baseConfig,
  {
    plugins: {
      careprep: {
        rules: {
          "no-query-raw-phi": noQueryRawPhi,
        },
      },
    },
    rules: {
      "careprep/no-query-raw-phi": "error",
    },
  },
];
