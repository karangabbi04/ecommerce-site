import type { ToolDefinition } from "../interface.js";
import { AnalyticsDefinitions } from "./analytics.tool.definition.js";
import { analyticsExecutor } from "./analytics.executor.js";

export const analyticsTools: ToolDefinition[] = AnalyticsDefinitions.map((definition) => ({
  name: definition.name,
  description: definition.description,
  parameters: definition.parameters,
  executor: analyticsExecutor[definition.name],
}));

export { analyticsExecutor };
