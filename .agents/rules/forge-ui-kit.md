---
trigger: glob
globs: "src/frontend/**"
---

# UI Kit conventions

- Import components only from `@forge/react` and `invoke` from `@forge/bridge`. The entry renders with `ForgeReconciler.render(...)`.
- Use only components that `@forge/react` exports (for example Box, Stack, Inline, Heading, Text, Button, LoadingButton, Select, Textfield, UserPicker, DynamicTable, Lozenge, SectionMessage, Spinner, Tabs, TabList, Tab, TabPanel, Link). If you want another one, check the UI Kit components page through the forge MCP server first.
- Spacing uses tokens like `space.100`, `space.200`. Colours use tokens like `color.background.neutral`. No raw CSS or hex colours.
- All data comes from resolver functions in `src/resolvers/ui.ts`, which return `{ ok, data }` or `{ ok: false, error }`. Show errors in a SectionMessage.
- Keep the screen plain and native looking. Tables over cards. Judges score design on a tidy native look.
